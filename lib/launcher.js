// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {buildCategories} from './categories.js';
import {OutlinedLabel, readLook} from './look.js';
import {Ring} from './ring.js';

const STAGE_WIDTH = 900;
const STAGE_HEIGHT = 480;

// The open launcher: a transparent full-screen layer with the two rings and the texts.
export class Launcher {
    constructor(ext) {
        this._ext = ext;
        this._actions = ext.actions;
        this._closed = false;
        this._scrollAccum = 0;
        this._drag = null;
        this._infoSourceId = 0;

        const monitor = Main.layoutManager.currentMonitor ?? Main.layoutManager.primaryMonitor;
        this._layer = new St.Widget({
            reactive: true,
            can_focus: true,
            x: monitor.x,
            y: monitor.y,
            width: monitor.width,
            height: monitor.height,
        });
        this._eventId = this._layer.connect('event', (_actor, event) => this._onEvent(event));
        this._stage = new St.Widget({
            x: Math.round((monitor.width - STAGE_WIDTH) / 2),
            y: Math.round((monitor.height - STAGE_HEIGHT) / 2),
            width: STAGE_WIDTH,
            height: STAGE_HEIGHT,
        });
        this._layer.add_child(this._stage);

        const look = readLook(ext.settings);
        // While dragging, click each time an item passes the front. Keys, wheel
        // and clicks play the sound right away instead (see _rotate).
        const tick = () => {
            if (this._drag?.moved)
                this._actions.playClick();
        };
        const centerX = STAGE_WIDTH / 2;
        this._top = new Ring(this._stage, look, tick,
            {centerX, centerY: 110, radius: 300, tilt: 40, scale: 1});
        this._bottom = new Ring(this._stage, look, tick,
            {centerX, centerY: 290, radius: 250, tilt: 32, scale: 0.82});

        this._createTexts(look);

        const {categories, timer, power} = buildCategories({
            settings: ext.settings,
            actions: this._actions,
            back: () => this._back(),
            schedule: minutes => this._schedule(minutes),
            openTimer: () => this._bottom.load(this._timerEntries, 0, true),
            refresh: () => this._refreshAll(),
        });
        this._timerEntries = timer;
        this._powerEntries = power;

        this._focus = this._top;
        this._top.load(categories);
        this._updateTexts();

        this._timeline = new Clutter.Timeline({actor: this._layer, duration: 1000, repeat_count: -1});
        this._frameId = this._timeline.connect('new-frame', () => {
            this._top.animate();
            this._bottom.animate();
        });
    }

    _createTexts(look) {
        const texts = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x: 0,
            y: 350,
            width: STAGE_WIDTH,
        });
        this._title = new OutlinedLabel('orbit-title');
        this._subtitle = new OutlinedLabel('orbit-subtitle');
        this._info = new OutlinedLabel('orbit-info');
        this._hint = new OutlinedLabel('orbit-hint');
        for (const label of [this._title, this._subtitle, this._info, this._hint]) {
            label.setLook(look);
            texts.add_child(label.actor);
        }
        this._info.actor.visible = this._ext.settings.get_boolean('show-info');
        this._stage.add_child(texts);
    }

    open() {
        Main.uiGroup.add_child(this._layer);
        this._grab = Main.pushModal(this._layer, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        this._layer.grab_key_focus();
        this._layer.opacity = 0;
        this._layer.ease({opacity: 255, duration: 120, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        this._timeline.start();

        this._actions.readScheduledShutdown().then(() => this._refreshAll());
        if (this._ext.settings.get_boolean('show-info')) {
            this._updateInfo();
            this._infoSourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
                this._updateInfo();
                return GLib.SOURCE_CONTINUE;
            });
        }
    }

    close() {
        if (this._closed)
            return;
        this._closed = true;
        if (this._infoSourceId) {
            GLib.source_remove(this._infoSourceId);
            this._infoSourceId = 0;
        }
        this._timeline.stop();
        this._timeline.disconnect(this._frameId);
        this._timeline = null;
        if (this._grab) {
            Main.popModal(this._grab);
            this._grab = null;
        }
        this._top.clear();
        this._bottom.clear();
        this._layer.disconnect(this._eventId);
        this._layer.destroy();
        this._layer = null;
        this._ext.launcherClosed(this);
    }

    // Texts below the rings

    _updateTexts() {
        const entry = this._focus.selected();
        if (entry) {
            this._title.text = entry.name;
            this._subtitle.text = entry.detail?.() ?? '';
        }
        this._hint.text = this._focus === this._top
            ? _('← → rotate  ·  Enter open  ·  Esc close')
            : _('← → rotate  ·  Enter choose  ·  ↑ or Esc back');
    }

    _refreshAll() {
        if (this._closed)
            return;
        this._top.refresh();
        this._bottom.refresh();
        this._updateTexts();
    }

    async _updateInfo() {
        const text = await this._actions.systemInfo.describe();
        if (!this._closed)
            this._info.text = text;
    }

    // Navigation

    _rotate(n) {
        this._actions.playClick();
        this._focus.rotate(n);
        this._updateTexts();
    }

    _openCategory() {
        this._bottom.load(this._top.selected().children, 0, true);
        this._focus = this._bottom;
        this._top.setFocused(false);
        this._updateTexts();
    }

    _closeBottom() {
        this._bottom.clear();
        this._focus = this._top;
        this._top.setFocused(true);
    }

    _back() {
        if (this._bottom.entries === this._timerEntries)
            this._bottom.load(this._powerEntries, this._powerEntries.findIndex(e => e.id === 'timer'), true);
        else
            this._closeBottom();
        this._updateTexts();
    }

    _activate() {
        this._actions.playClick();
        if (this._focus === this._top) {
            this._openCategory();
            return;
        }
        const entry = this._bottom.selected();
        if (entry.closes) {
            this.close();
            entry.run();
            return;
        }
        entry.run();
        this._updateTexts();
        this._actions.runLater(250, () => this._refreshAll());
    }

    async _schedule(minutes) {
        await this._actions.scheduleShutdown(minutes);
        if (this._closed)
            return;
        this._back();
        this._refreshAll();
    }

    // Keyboard and mouse

    _onEvent(event) {
        switch (event.type()) {
        case Clutter.EventType.KEY_PRESS:
            return this._onKeyPress(event);
        case Clutter.EventType.SCROLL:
            return this._onScroll(event);
        case Clutter.EventType.BUTTON_PRESS:
            return this._onButtonPress(event);
        case Clutter.EventType.MOTION:
            return this._onMotion(event);
        case Clutter.EventType.BUTTON_RELEASE:
            return this._onButtonRelease();
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _onKeyPress(event) {
        const key = event.get_key_symbol();
        const state = event.get_state();
        if (state & (Clutter.ModifierType.SUPER_MASK | Clutter.ModifierType.MOD4_MASK)) {
            this.close();       // pressing the shortcut again closes it
        } else if (key === Clutter.KEY_Escape) {
            if (this._focus === this._top)
                this.close();
            else
                this._back();
        } else if (key === Clutter.KEY_Right || key === Clutter.KEY_Tab) {
            this._rotate(1);
        } else if (key === Clutter.KEY_Left || key === Clutter.KEY_ISO_Left_Tab) {
            this._rotate(-1);
        } else if (key === Clutter.KEY_Down && this._focus === this._top) {
            this._openCategory();
        } else if (key === Clutter.KEY_Up && this._focus === this._bottom) {
            this._back();
        } else if ([Clutter.KEY_Return, Clutter.KEY_KP_Enter, Clutter.KEY_space].includes(key)) {
            this._activate();
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _onScroll(event) {
        const direction = event.get_scroll_direction();
        let n = 0;
        if (direction === Clutter.ScrollDirection.SMOOTH) {
            const [dx, dy] = event.get_scroll_delta();
            this._scrollAccum += Math.abs(dy) >= Math.abs(dx) ? dy : dx;
            if (Math.abs(this._scrollAccum) >= 1) {
                n = Math.sign(this._scrollAccum);
                this._scrollAccum = 0;
            }
        } else if (direction === Clutter.ScrollDirection.DOWN || direction === Clutter.ScrollDirection.RIGHT) {
            n = 1;
        } else {
            n = -1;
        }
        if (n)
            this._rotate(n);
        return Clutter.EVENT_STOP;
    }

    _stagePoint(event) {
        const [stageX, stageY] = event.get_coords();
        const [, x, y] = this._stage.transform_stage_point(stageX, stageY);
        return [x, y];
    }

    _ringAt(y) {
        if (this._bottom.items.length && this._bottom.containsY(y))
            return this._bottom;
        if (this._top.containsY(y))
            return this._top;
        return null;
    }

    _onButtonPress(event) {
        const [x, y] = this._stagePoint(event);
        const ring = this._ringAt(y);
        this._drag = {x, y, ring, startAngle: ring?.target ?? 0, moved: false};
        return Clutter.EVENT_STOP;
    }

    _onMotion(event) {
        const drag = this._drag;
        if (!drag?.ring || drag.ring !== this._focus)
            return Clutter.EVENT_PROPAGATE;
        const [x] = this._stagePoint(event);
        const dx = x - drag.x;
        if (!drag.moved && Math.abs(dx) < 6)
            return Clutter.EVENT_STOP;
        drag.moved = true;
        drag.ring.target = drag.ring.angle = drag.startAngle + dx / drag.ring.radius;
        drag.ring.layout();
        this._updateTexts();
        return Clutter.EVENT_STOP;
    }

    _onButtonRelease() {
        const drag = this._drag;
        this._drag = null;
        if (!drag)
            return Clutter.EVENT_STOP;

        const ring = drag.ring;
        if (drag.moved) {
            ring.snap();
            this._updateTexts();
            return Clutter.EVENT_STOP;
        }

        const i = ring ? ring.itemAt(drag.x, drag.y) : null;
        if (i === null) {
            if (!ring)
                this.close();       // a click outside the rings closes the launcher
            return Clutter.EVENT_STOP;
        }

        if (ring === this._top && this._focus === this._bottom) {
            // Switch category while the bottom ring is open.
            this._closeBottom();
            this._top.rotateTo(i);
            this._openCategory();
        } else if (i === ring.index()) {
            this._activate();
        } else {
            this._actions.playClick();
            ring.rotateTo(i);
            this._updateTexts();
        }
        return Clutter.EVENT_STOP;
    }
}
