// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {setStyleClass} from './utils.js';

const ITEM_SIZE = 104;          // size of the item in front
const MIN_SCALE = 0.38;         // scale of the item furthest back
const NO_SHADOW = '0 0 0 0 transparent';

class RingItem {
    constructor(entry, look) {
        this.entry = entry;
        const [iconName, fallback] = [].concat(entry.icon);
        this.actor = new St.Bin({
            style_class: 'orbit-item',
            style: `box-shadow: ${look.outline ? `0 0 0 2px ${look.outlineColor}` : NO_SHADOW};`,
            width: ITEM_SIZE,
            height: ITEM_SIZE,
            child: new St.Icon({
                icon_name: iconName,
                fallback_icon_name: fallback ?? 'application-x-executable-symbolic',
                icon_size: 42,
                style_class: 'orbit-icon',
                style: `color: ${look.textColor}; icon-shadow: ${look.outline ? `0 0 3px ${look.outlineColor}` : NO_SHADOW};`,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }),
        });
        this.actor.set_pivot_point(0.5, 0.5);
    }

    destroy() {
        this.actor.destroy();
        this.actor = null;
        this.entry = null;
    }

    setSelected(selected) {
        setStyleClass(this.actor, 'selected', selected);
    }

    refresh() {
        setStyleClass(this.actor, 'active', Boolean(this.entry.active?.()));
    }
}

// A ring seen from the side: the selected item is in front, the others shrink and fade behind.
export class Ring {
    constructor(stage, look, onTick, {centerX, centerY, radius, tilt, scale}) {
        this._stage = stage;
        this._look = look;
        this._onTick = onTick;
        this._centerX = centerX;
        this._centerY = centerY;
        this._tilt = tilt;
        this._scale = scale;
        this.radius = radius;
        this.items = [];
        this.entries = null;
        this.angle = 0;
        this.target = 0;
        this._order = [];
        this._lastIndex = null;
        this._focused = true;
    }

    get step() {
        return 2 * Math.PI / Math.max(1, this.items.length);
    }

    load(entries, start = 0, spinIn = false) {
        this.clear();
        this.entries = entries;
        this.items = entries.map(e => new RingItem(e, this._look));
        for (const item of this.items) {
            item.refresh();
            this._stage.add_child(item.actor);
        }
        this.target = -start * this.step;
        this.angle = this.target + (spinIn ? this.step * 1.5 : 0);
        this.layout();
    }

    clear() {
        for (const item of this.items)
            item.destroy();
        this.items = [];
        this.entries = null;
        this._order = [];
        this._lastIndex = null;
    }

    index(angle = this.target) {
        const n = this.items.length;
        return ((Math.round(-angle / this.step) % n) + n) % n;
    }

    selected() {
        return this.items.length ? this.items[this.index()].entry : null;
    }

    geometry(i, angle = this.angle) {
        const a = i * this.step + angle;
        const depth = (Math.cos(a) + 1) / 2;        // 0 = back, 1 = front
        return {
            x: this._centerX + this.radius * Math.sin(a),
            y: this._centerY - this._tilt * (1 - depth),
            scale: this._scale * (MIN_SCALE + (1 - MIN_SCALE) * depth ** 1.3),
            depth,
        };
    }

    layout() {
        if (!this.items.length)
            return;
        const current = this.index(this.angle);
        if (this._lastIndex !== null && current !== this._lastIndex)
            this._onTick();         // an item passed through the front
        this._lastIndex = current;

        const depths = [];
        this.items.forEach((item, i) => {
            const {x, y, scale, depth} = this.geometry(i);
            item.setSelected(i === current);
            item.actor.set_position(Math.round(x - ITEM_SIZE / 2), Math.round(y - ITEM_SIZE / 2));
            item.actor.set_scale(scale, scale);
            item.actor.opacity = Math.round(255 * (0.12 + 0.88 * depth ** 1.6) * (this._focused ? 1 : 0.45));
            depths.push([depth, i]);
        });

        // Items closer to the front are painted on top.
        const order = depths.sort((a, b) => a[0] - b[0]).map(d => d[1]);
        if (order.join() !== this._order.join()) {
            this._order = order;
            for (const i of order)
                this._stage.set_child_above_sibling(this.items[i].actor, null);
        }
    }

    animate() {
        const diff = this.target - this.angle;
        if (!this.items.length || Math.abs(diff) <= 0.0005)
            return;
        this.angle += Math.abs(diff) > 0.002 ? diff * 0.22 : diff;
        this.layout();
    }

    rotate(n) {
        this.target = Math.round(this.target / this.step) * this.step - n * this.step;
    }

    rotateTo(i) {
        const len = this.items.length;
        let n = (((i - this.index()) % len) + len) % len;
        if (n > len / 2)
            n -= len;
        this.rotate(n);
    }

    snap() {
        this.target = Math.round(this.target / this.step) * this.step;
    }

    setFocused(focused) {
        this._focused = focused;
        this.layout();
    }

    refresh() {
        for (const item of this.items)
            item.refresh();
    }

    itemAt(x, y) {
        for (const i of [...this._order].reverse()) {
            const g = this.geometry(i);
            if (Math.hypot(x - g.x, y - g.y) <= ITEM_SIZE * g.scale / 2)
                return i;
        }
        return null;
    }

    containsY(y) {
        return y >= this._centerY - this._tilt - ITEM_SIZE * this._scale / 2 - 10 &&
               y <= this._centerY + ITEM_SIZE * this._scale / 2 + 10;
    }
}
