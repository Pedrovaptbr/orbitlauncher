// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {readOrder, sortItems} from './order.js';

const SHUTDOWN_TIMES = [15, 30, 60, 120];

// Every entry has an icon (or [icon, fallback]), a name and a detail() for the
// line below the name. Actions have run(); categories have children.
// closes: the launcher closes before run(). active(): the item is highlighted.
export function buildCategories({settings, actions, back, schedule, openTimer, refresh}) {
    const onOff = (fn, on = _('On'), off = _('Off')) => () => (fn() ? on : off);
    const backEntry = {
        icon: 'go-previous-symbolic', name: _('Back'),
        run: back, detail: () => _('back to the categories'),
    };

    const sound = sortItems(settings, 'sound', [
        {id: 'output', icon: 'audio-speakers-symbolic', name: _('Output device'),
            run: () => actions.nextOutput(), detail: () => actions.outputName()},
        {id: 'volume-up', icon: 'audio-volume-high-symbolic', name: _('Volume up'),
            run: () => actions.changeVolume(1), detail: () => actions.volumeText()},
        {id: 'volume-down', icon: 'audio-volume-low-symbolic', name: _('Volume down'),
            run: () => actions.changeVolume(-1), detail: () => actions.volumeText()},
        {id: 'mic', icon: 'microphone-disabled-symbolic', name: _('Mute microphone'),
            run: () => actions.toggleMic(), active: () => actions.micMuted(),
            detail: onOff(() => actions.micMuted(), _('Muted'), _('On'))},
    ]);

    const screen = sortItems(settings, 'screen', [
        {id: 'night-light', icon: 'night-light-symbolic', name: _('Night light'),
            run: () => actions.toggleNightLight(), active: () => actions.nightLight(),
            detail: onOff(() => actions.nightLight())},
        {id: 'dark-style', icon: 'weather-clear-night-symbolic', name: _('Dark style'),
            run: () => actions.toggleDarkStyle(), active: () => actions.darkStyle(),
            detail: onOff(() => actions.darkStyle(), _('Dark'), _('Light'))},
        {id: 'screenshot', icon: 'camera-photo-symbolic', name: _('Screenshot'), closes: true,
            run: () => actions.screenshot(), detail: () => _('opens the screenshot tool')},
        {id: 'blank', icon: ['video-display-symbolic', 'display-brightness-symbolic'], name: _('Turn off screen'),
            closes: true, run: () => actions.blankScreen(),
            detail: () => _('move the mouse to turn it back on')},
    ]);

    const system = sortItems(settings, 'system', [
        {id: 'bluetooth', icon: 'bluetooth-active-symbolic', name: _('Bluetooth'),
            run: () => actions.toggleBluetooth(), active: () => actions.bluetoothOn(),
            detail: onOff(() => actions.bluetoothOn())},
        {id: 'dnd', icon: 'notifications-disabled-symbolic', name: _('Do not disturb'),
            run: () => actions.toggleDoNotDisturb(), active: () => actions.doNotDisturb(),
            detail: onOff(() => actions.doNotDisturb())},
        {id: 'ip', icon: 'network-wired-symbolic', name: _('Show IP address'),
            run: () => actions.updateIp().then(refresh),
            detail: () => actions.ip ?? _('press Enter to see it')},
    ]);

    const commands = [];
    for (let n = 1; n <= 4; n++) {
        const name = settings.get_string(`command-${n}-name`).trim();
        const command = settings.get_string(`command-${n}-command`).trim();
        const inTerminal = settings.get_boolean(`command-${n}-terminal`);
        if (!command)
            continue;
        commands.push({
            icon: inTerminal ? 'utilities-terminal-symbolic' : 'system-run-symbolic',
            name: name || command, closes: true, detail: () => command,
            run: () => actions.runCommand(command, inTerminal),
        });
    }

    const shutdownNames = {
        15: _('Shut down in 15 minutes'),
        30: _('Shut down in 30 minutes'),
        60: _('Shut down in 1 hour'),
        120: _('Shut down in 2 hours'),
    };
    const timer = [
        ...SHUTDOWN_TIMES.map(minutes => ({
            icon: 'alarm-symbolic', name: shutdownNames[minutes],
            run: () => schedule(minutes), detail: () => actions.scheduledText(),
        })),
        {icon: 'process-stop-symbolic', name: _('Cancel shutdown'),
            run: () => schedule(null), detail: () => actions.scheduledText()},
        {icon: 'go-previous-symbolic', name: _('Back'),
            run: back, detail: () => _('back to Power')},
    ];

    const power = sortItems(settings, 'power', [
        {id: 'lock', icon: 'system-lock-screen-symbolic', name: _('Lock screen'), closes: true,
            run: () => actions.lockScreen(), detail: () => _('asks for your password to come back')},
        {id: 'suspend', icon: 'media-playback-pause-symbolic', name: _('Suspend'), closes: true,
            run: () => actions.suspend(), detail: () => _('press the power button to wake up')},
        {id: 'timer', icon: 'alarm-symbolic', name: _('Shut down in…'),
            run: openTimer, active: () => actions.scheduledShutdown !== null,
            detail: () => actions.scheduledText()},
    ]);

    const category = (key, icon, name, children) => {
        if (!settings.get_boolean(key) || !children.length)
            return [];
        return [{
            icon, name, children: [...children, backEntry],
            detail: () => children.map(c => c.name).join(' · '),
        }];
    };

    const byId = {
        sound: () => category('show-sound', 'audio-volume-high-symbolic', _('Sound'), sound),
        screen: () => category('show-screen', ['video-display-symbolic', 'preferences-desktop-display-symbolic'],
            _('Screen'), screen),
        system: () => category('show-system', ['emblem-system-symbolic', 'preferences-system-symbolic'],
            _('System'), system),
        commands: () => category('show-commands', 'utilities-terminal-symbolic', _('Commands'), commands),
        power: () => category('show-power', 'system-shutdown-symbolic', _('Power'), power),
    };
    // The first one in the order is in front when the launcher opens.
    let categories = readOrder(settings).flatMap(id => byId[id]());
    if (!categories.length) {
        categories = [{
            icon: 'dialog-information-symbolic', name: _('Nothing enabled'), children: [backEntry],
            detail: () => _('enable some categories in the extension settings'),
        }];
    }

    return {categories, timer, power: [...power, backEntry]};
}
