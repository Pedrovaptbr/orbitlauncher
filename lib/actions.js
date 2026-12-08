// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GnomeBluetooth from 'gi://GnomeBluetooth?version=3.0';
import Gvc from 'gi://Gvc';
import NM from 'gi://NM';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SystemInfo} from './systemInfo.js';
import {callLogind} from './utils.js';

Gio._promisify(NM.Client, 'new_async');

const TERMINALS = {
    'ptyxis': cmd => ['ptyxis', '--new-window', '--', ...cmd],
    'kgx': cmd => ['kgx', '--', ...cmd],
    'gnome-terminal': cmd => ['gnome-terminal', '--', ...cmd],
    'konsole': cmd => ['konsole', '-e', ...cmd],
    'xterm': cmd => ['xterm', '-e', ...cmd],
};

// Everything the launcher items do. Created in enable() and destroyed in disable().
export class Actions {
    constructor(settings, extensionDir) {
        this._settings = settings;
        this._defaultClick = extensionDir.get_child('sounds').get_child('click.wav');
        this._colorSettings = new Gio.Settings({schema_id: 'org.gnome.settings-daemon.plugins.color'});
        this._interfaceSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._notificationSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._mixer = new Gvc.MixerControl({name: 'Orbit Launcher'});
        this._mixer.open();
        this._bluetooth = new GnomeBluetooth.Client();
        this._nm = null;
        this._sources = new Set();
        this._idleWatch = 0;
        this._lastClick = 0;

        this.systemInfo = new SystemInfo();
        this.ip = null;
        this.scheduledShutdown = null;

        this._updateClickSound();
        this._soundFileId = settings.connect('changed::sound-file', () => this._updateClickSound());
    }

    destroy() {
        for (const id of this._sources)
            GLib.source_remove(id);
        this._sources = null;

        if (this._idleWatch) {
            global.backend.get_core_idle_monitor().remove_watch(this._idleWatch);
            this._idleWatch = 0;
        }

        this._settings.disconnect(this._soundFileId);
        this._mixer.close();
        this._mixer = null;
        this._bluetooth = null;
        this._nm = null;
        this._colorSettings = null;
        this._interfaceSettings = null;
        this._notificationSettings = null;
        this._settings = null;
        this.systemInfo = null;
    }

    runLater(ms, callback) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._sources.delete(id);
            callback();
            return GLib.SOURCE_REMOVE;
        });
        this._sources.add(id);
    }

    // Click sound

    _updateClickSound() {
        // The sound chosen in the preferences, or the built-in click when none
        // was chosen or the chosen file no longer exists.
        const path = this._settings.get_string('sound-file');
        const custom = path ? Gio.File.new_for_path(path) : null;
        this._clickSound = custom?.query_exists(null) ? custom : this._defaultClick;
    }

    playClick() {
        if (!this._settings.get_boolean('sound'))
            return;
        // Fast spins pass many items in a row; one click every 35 ms is enough.
        const now = GLib.get_monotonic_time();
        if (now - this._lastClick < 35000)
            return;
        this._lastClick = now;
        global.display.get_sound_player().play_from_file(this._clickSound, _('Click'), null);
    }

    // Sound

    nextOutput() {
        const sinks = this._mixer.get_sinks();
        if (sinks.length < 2)
            return;
        const current = this._mixer.get_default_sink();
        const i = sinks.findIndex(s => s.id === current?.id);
        this._mixer.set_default_sink(sinks[(i + 1) % sinks.length]);
    }

    outputName() {
        return this._mixer.get_default_sink()?.get_description() ?? '?';
    }

    volumeText() {
        const sink = this._mixer.get_default_sink();
        if (!sink)
            return '?';
        const percent = Math.round(100 * sink.volume / this._mixer.get_vol_max_norm());
        return sink.is_muted ? _('%d%% (muted)').format(percent) : `${percent}%`;
    }

    changeVolume(direction) {
        const sink = this._mixer.get_default_sink();
        if (!sink)
            return;
        const max = this._mixer.get_vol_max_norm();
        sink.volume = Math.max(0, Math.min(max, sink.volume + direction * max * 0.05));
        sink.push_volume();
        if (direction > 0 && sink.is_muted)
            sink.change_is_muted(false);
    }

    micMuted() {
        return this._mixer.get_default_source()?.is_muted ?? false;
    }

    toggleMic() {
        const source = this._mixer.get_default_source();
        source?.change_is_muted(!source.is_muted);
    }

    // Screen

    nightLight() {
        return this._colorSettings.get_boolean('night-light-enabled');
    }

    toggleNightLight() {
        this._colorSettings.set_boolean('night-light-enabled', !this.nightLight());
    }

    darkStyle() {
        return this._interfaceSettings.get_string('color-scheme') === 'prefer-dark';
    }

    toggleDarkStyle() {
        this._interfaceSettings.set_string('color-scheme', this.darkStyle() ? 'default' : 'prefer-dark');
    }

    screenshot() {
        // Wait a moment so the launcher is gone before the screenshot UI opens.
        this.runLater(150, () => Main.screenshotUI.open().catch(logError));
    }

    blankScreen() {
        // Wait for the keys to be released, then blank the screen and turn it
        // back on at the next user activity.
        this.runLater(800, () => {
            this._setPowerSave(1);
            const monitor = global.backend.get_core_idle_monitor();
            if (this._idleWatch)
                monitor.remove_watch(this._idleWatch);
            this._idleWatch = monitor.add_user_active_watch(() => {
                this._idleWatch = 0;
                this._setPowerSave(0);
            });
        });
    }

    _setPowerSave(mode) {
        Gio.DBus.session.call('org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig',
            'org.freedesktop.DBus.Properties', 'Set',
            new GLib.Variant('(ssv)', ['org.gnome.Mutter.DisplayConfig', 'PowerSaveMode',
                new GLib.Variant('i', mode)]),
            null, Gio.DBusCallFlags.NONE, -1, null).catch(logError);
    }

    // System

    bluetoothOn() {
        return this._bluetooth.default_adapter_powered;
    }

    toggleBluetooth() {
        this._bluetooth.default_adapter_powered = !this.bluetoothOn();
    }

    doNotDisturb() {
        return !this._notificationSettings.get_boolean('show-banners');
    }

    toggleDoNotDisturb() {
        this._notificationSettings.set_boolean('show-banners', this.doNotDisturb());
    }

    async updateIp() {
        try {
            this._nm ??= await NM.Client.new_async(null);
            const config = this._nm?.get_primary_connection()?.get_ip4_config();
            this.ip = config?.get_addresses()[0]?.get_address() ?? _('no network');
        } catch (e) {
            logError(e);
            this.ip = _('no network');
        }
    }

    // Power

    lockScreen() {
        this.runLater(100, () => Main.screenShield?.lock(true));
    }

    suspend() {
        this.runLater(300, () => callLogind('Suspend', new GLib.Variant('(b)', [false])).catch(logError));
    }

    async readScheduledShutdown() {
        // Seconds since the epoch, or null when nothing is scheduled.
        try {
            const reply = await callLogind('Get',
                new GLib.Variant('(ss)', ['org.freedesktop.login1.Manager', 'ScheduledShutdown']),
                'org.freedesktop.DBus.Properties');
            const [type, usec] = reply.deepUnpack()[0].deepUnpack();
            this.scheduledShutdown = type && Number(usec) < 2 ** 63 ? Math.floor(Number(usec) / 1e6) : null;
        } catch (e) {
            logError(e);
            this.scheduledShutdown = null;
        }
    }

    scheduledText() {
        if (this.scheduledShutdown === null)
            return _('nothing scheduled');
        const time = GLib.DateTime.new_from_unix_local(this.scheduledShutdown);
        return _('shuts down at %s').format(time.format('%H:%M'));
    }

    async scheduleShutdown(minutes) {
        try {
            if (minutes === null) {
                await callLogind('CancelScheduledShutdown');
            } else {
                const usec = (Date.now() + minutes * 60000) * 1000;
                await callLogind('ScheduleShutdown', new GLib.Variant('(st)', ['poweroff', usec]));
            }
        } catch (e) {
            logError(e);
            Main.notifyError(_('Orbit Launcher'), _('Could not schedule the shutdown.'));
        }
        await this.readScheduledShutdown();
    }

    // Custom commands

    runCommand(command, inTerminal) {
        try {
            let argv;
            if (inTerminal) {
                const terminal = Object.keys(TERMINALS).find(t => GLib.find_program_in_path(t));
                if (!terminal) {
                    Main.notifyError(_('Orbit Launcher'), _('No terminal was found.'));
                    return;
                }
                const shell = GLib.getenv('SHELL') || '/bin/sh';
                argv = TERMINALS[terminal]([shell, '-lic', command]);
            } else {
                [, argv] = GLib.shell_parse_argv(command);
            }
            Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
        } catch (e) {
            logError(e);
            Main.notifyError(_('Orbit Launcher'), _('Could not run: %s').format(command));
        }
    }
}
