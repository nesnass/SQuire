package Plugins::Squire::Settings;

use strict;
use base qw(Slim::Web::Settings);

use Slim::Utils::Prefs;

my $prefs = preferences('plugin.squire');

sub name {
	return Slim::Web::HTTP::CSRF->protectName('PLUGIN_SQUIRE');
}

sub page {
	return Slim::Web::HTTP::CSRF->protectURI('plugins/Squire/settings/basic.html');
}

sub prefs {
	return ($prefs, 'lyrplay');
}

1;
