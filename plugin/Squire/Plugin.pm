package Plugins::Squire::Plugin;

# LMS registers this plugin's HTML/ directory as a skin. The code here takes portable players (phones) out of
# their sync group once they've been idle for a while. Without it a phone grouped at home stays grouped, and
# playing from it later (in the car, say) also starts the house speakers. LyrPlay and CarPlay talk to LMS
# directly, so the skin can't do this itself.
#
# It also lets LyrPlay open Squire. LyrPlay always loads /material/, and its page URL is the only request there
# with an appSettings=lmsstream:// parameter
use strict;
use base qw(Slim::Plugin::Base);

use HTTP::Status qw(RC_MOVED_TEMPORARILY);

use Slim::Control::Request;
use Slim::Utils::Prefs;
use Slim::Utils::Timers;
use Slim::Web::HTTP;
use Slim::Web::Pages;

use constant IDLE_SECONDS => 20 * 60;

# Raw functions run before LMS picks a skin, so this catches /material/ ahead of Material. The pattern is kept
# so it can be deleted again: Slim::Web::Pages has no remove call
my $MATERIAL_INDEX = qr{^/material/$};

# Per-player prefs: 'portable' is set from Squire's room menu; 'idleSince' is kept as a pref, not in memory, so
# a phone that reconnects after a server restart is still taken out of its group
my $prefs = preferences('plugin.squire');

sub initPlugin {
	my $class = shift;
	$class->SUPER::initPlugin(@_);

	if (main::WEBUI) {
		require Plugins::Squire::Settings;
		Plugins::Squire::Settings->new;
	}
	_setLyrPlay($prefs->get('lyrplay'));
	$prefs->setChange(sub { _setLyrPlay($_[1]) }, 'lyrplay');

	Slim::Control::Request::subscribe(
		\&_onEvent,
		[['client', 'playlist', 'play', 'pause', 'stop', 'mode', 'power', 'sync', 'playerpref']],
	);
}

sub shutdownPlugin {
	Slim::Control::Request::unsubscribe(\&_onEvent);
	_setLyrPlay(0);
}

my $redirecting = 0;

sub _setLyrPlay {
	my $on = shift ? 1 : 0;
	return if $on == $redirecting;
	if ($on) {
		Slim::Web::Pages->addRawFunction($MATERIAL_INDEX, \&_redirectMaterial);
	} else {
		delete $Slim::Web::Pages::rawFunctions{$MATERIAL_INDEX};
	}
	$redirecting = $on;
}

# LyrPlay goes to Squire; anything else goes to the same Material page by a path this handler doesn't catch
sub _redirectMaterial {
	my ($httpClient, $response) = @_;
	my $query = $response->request->uri->query;
	my $target = defined $query && $query =~ /(?:^|&)appSettings=lmsstream(?::|%3A)/i ? '/squire/' : '/material/index.html';
	$target .= "?$query" if defined $query && length $query;

	$response->code(RC_MOVED_TEMPORARILY);
	$response->header('Location' => $target);
	$response->header('Cache-Control' => 'no-store');
	Slim::Web::HTTP::addHTTPResponse($httpClient, $response, \'', 1, 0);
}

sub _onEvent {
	my $client = shift->client() || return;
	# Deferred so a reconnecting player has restored its sync group before it's checked
	Slim::Utils::Timers::killTimers($client, \&_check);
	Slim::Utils::Timers::setTimer($client, time() + 1, \&_check);
}

sub _isActive {
	my $client = shift;
	my $connected = $client->can('connected') ? $client->connected : 1;
	return $connected && $client->isPlaying;
}

sub _check {
	my $client = shift;
	my $cprefs = $prefs->client($client);
	Slim::Utils::Timers::killTimers($client, \&_leave);

	if (!$cprefs->get('portable') || !$client->isSynced || _isActive($client)) {
		$cprefs->remove('idleSince');
		return;
	}

	my $since = $cprefs->get('idleSince');
	$cprefs->set('idleSince', $since = time()) unless $since;
	Slim::Utils::Timers::setTimer($client, $since + IDLE_SECONDS, \&_leave);
}

sub _leave {
	my $client = shift;
	$prefs->client($client)->remove('idleSince');
	return if !$client->isSynced || _isActive($client);
	$client->execute(['sync', '-']);
}

1;
