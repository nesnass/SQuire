package Plugins::Squire::Plugin;

# LMS registers this plugin's HTML/ directory as a skin. The code here takes portable players (phones) out of
# their sync group once they've been idle for a while. Without it a phone grouped at home stays grouped, and
# playing from it later (in the car, say) also starts the house speakers. LyrPlay and CarPlay talk to LMS
# directly, so the skin can't do this itself
use strict;
use base qw(Slim::Plugin::Base);

use Slim::Control::Request;
use Slim::Utils::Prefs;
use Slim::Utils::Timers;

use constant IDLE_SECONDS => 20 * 60;

# Per-player prefs: 'portable' is set from Squire's room menu; 'idleSince' is kept as a pref, not in memory, so
# a phone that reconnects after a server restart is still taken out of its group
my $prefs = preferences('plugin.squire');

sub initPlugin {
	my $class = shift;
	$class->SUPER::initPlugin(@_);
	Slim::Control::Request::subscribe(
		\&_onEvent,
		[['client', 'playlist', 'play', 'pause', 'stop', 'mode', 'power', 'sync', 'playerpref']],
	);
}

sub shutdownPlugin {
	Slim::Control::Request::unsubscribe(\&_onEvent);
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
