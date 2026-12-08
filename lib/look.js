// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Clutter from 'gi://Clutter';
import St from 'gi://St';

const OUTLINE_OFFSETS = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]];

// Colors, font and outline chosen in the preferences.
export function readLook(settings) {
    const family = settings.get_string('font-family').replace(/["';{}]/g, '').trim();
    return {
        textColor: settings.get_string('text-color'),
        outlineColor: settings.get_string('outline-color'),
        outline: settings.get_boolean('outline'),
        fontCss: family ? ` font-family: "${family}";` : '',
    };
}

// Text with an outline, made of copies in the outline color offset behind it.
export class OutlinedLabel {
    constructor(styleClass) {
        this.actor = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._labels = OUTLINE_OFFSETS.map(([x, y]) => new St.Label({
            style_class: `${styleClass} orbit-outline`,
            translation_x: x,
            translation_y: y,
        }));
        this._labels.push(new St.Label({style_class: styleClass}));
        for (const label of this._labels)
            this.actor.add_child(label);
    }

    set text(text) {
        for (const label of this._labels)
            label.text = text;
    }

    setLook(look) {
        const front = this._labels[this._labels.length - 1];
        front.style = `color: ${look.textColor};${look.fontCss}`;
        for (const label of this._labels.slice(0, -1)) {
            label.style = `color: ${look.outlineColor};${look.fontCss}`;
            label.visible = look.outline;
        }
    }
}
