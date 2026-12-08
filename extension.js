// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr
//
// Orbit Launcher: a quick-actions launcher shown as two 3D rings.
// The top ring holds categories; choosing one opens a second ring below it.

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Actions} from './lib/actions.js';
import {Launcher} from './lib/launcher.js';

export default class OrbitLauncherExtension extends Extension {
    enable() {
        this.settings = this.getSettings();
        this.actions = new Actions(this.settings, this.dir);
        this._launcher = null;

        Main.wm.addKeybinding('shortcut', this.settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW, () => this._toggleLauncher());
    }

    disable() {
        Main.wm.removeKeybinding('shortcut');
        this._launcher?.close();
        this._launcher = null;
        this.actions.destroy();
        this.actions = null;
        this.settings = null;
    }

    _toggleLauncher() {
        if (this._launcher) {
            this._launcher.close();
            return;
        }
        this._launcher = new Launcher(this);
        this._launcher.open();
    }

    launcherClosed(launcher) {
        if (this._launcher === launcher)
            this._launcher = null;
    }
}
