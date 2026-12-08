// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {CATEGORY_IDS, ITEM_IDS, readOrder} from './lib/order.js';

// The order editor: the top ring seen from above, the front at the bottom.
const ORDER_WIDTH = 360;
const ORDER_HEIGHT = 370;
const ORDER_RADIUS = 120;
const ORDER_CENTER_X = ORDER_WIDTH / 2;
const ORDER_CENTER_Y = 165;
const BUBBLE_SIZE = 88;
const DRAG_THRESHOLD = 5;

const ORDER_CSS = `
.orbit-bubble {
    border-radius: 999px;
    background-color: alpha(currentColor, 0.08);
    box-shadow: inset 0 0 0 1px alpha(currentColor, 0.15);
}
.orbit-bubble.initial {
    background-color: alpha(@accent_bg_color, 0.25);
    box-shadow: inset 0 0 0 2px @accent_bg_color;
}
.orbit-bubble.off { opacity: 0.4; }
.orbit-bubble.back { opacity: 0.6; background-color: transparent; }
.orbit-bubble-badge { color: @accent_color; font-weight: bold; }
`;

export default class OrbitLauncherPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;
        window.set_default_size(560, 720);

        window.add(this._generalPage(settings, window));
        window.add(this._commandsPage(settings));
    }

    _generalPage(settings, window) {
        const page = new Adw.PreferencesPage({
            title: _('General'),
            icon_name: 'preferences-system-symbolic',
        });

        const shortcutGroup = new Adw.PreferencesGroup({
            title: _('Shortcut'),
            description: GLib.markup_escape_text(
                _('Examples: <Super>z, <Control><Alt>r, <Super>space. Press Enter to save.'), -1),
        });
        const shortcut = new Adw.EntryRow({
            title: _('Shortcut that opens the launcher'),
            text: settings.get_strv('shortcut')[0] ?? '',
            show_apply_button: true,
        });
        shortcut.connect('apply', () => {
            const accel = shortcut.text.trim();
            const [ok, key] = Gtk.accelerator_parse(accel);
            if (ok && key) {
                shortcut.remove_css_class('error');
                settings.set_strv('shortcut', [accel]);
            } else {
                shortcut.add_css_class('error');
            }
        });
        shortcutGroup.add(shortcut);
        page.add(shortcutGroup);

        const categoriesGroup = new Adw.PreferencesGroup({title: _('Categories')});
        const switches = [
            ['show-sound', _('Sound'), _('Output device, volume and microphone')],
            ['show-screen', _('Screen'), _('Night light, dark style, screenshot and turn off the screen')],
            ['show-system', _('System'), _('Bluetooth, do not disturb and IP address')],
            ['show-commands', _('Commands'), _('Your own commands, set in the Commands page')],
            ['show-power', _('Power'), _('Lock, suspend and shut down with a timer')],
            ['show-info', _('System information'), _('CPU, memory, temperature and battery below the rings')],
        ];
        for (const [key, title, subtitle] of switches) {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            categoriesGroup.add(row);
        }
        page.add(categoriesGroup);
        page.add(this._orderGroup(settings));
        page.add(this._appearanceGroup(settings, window));

        return page;
    }

    _orderGroup(settings) {
        const reset = new Gtk.Button({
            label: _('Restore order'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        const group = new Adw.PreferencesGroup({
            title: _('Order'),
            description: _('Each ring seen from above. Drag an item to another place to change the order, or click one to make it the first one shown.'),
            header_suffix: reset,
        });

        const css = new Gtk.CssProvider();
        css.load_from_string(ORDER_CSS);
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), css,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

        const rings = [
            {
                title: _('Categories'), key: 'category-order', ids: CATEGORY_IDS,
                isOn: id => settings.get_boolean(`show-${id}`),
                watch: CATEGORY_IDS.map(id => `show-${id}`),
                names: {
                    sound: [_('Sound'), 'audio-volume-high-symbolic'],
                    screen: [_('Screen'), 'video-display-symbolic'],
                    system: [_('System'), 'emblem-system-symbolic'],
                    commands: [_('Commands'), 'utilities-terminal-symbolic'],
                    power: [_('Power'), 'system-shutdown-symbolic'],
                },
            },
            {
                title: _('Sound'), key: 'sound-order', ids: ITEM_IDS.sound, withBack: true,
                names: {
                    'output': [_('Output device'), 'audio-speakers-symbolic'],
                    'volume-up': [_('Volume up'), 'audio-volume-high-symbolic'],
                    'volume-down': [_('Volume down'), 'audio-volume-low-symbolic'],
                    'mic': [_('Mute microphone'), 'microphone-disabled-symbolic'],
                },
            },
            {
                title: _('Screen'), key: 'screen-order', ids: ITEM_IDS.screen, withBack: true,
                names: {
                    'night-light': [_('Night light'), 'night-light-symbolic'],
                    'dark-style': [_('Dark style'), 'weather-clear-night-symbolic'],
                    'screenshot': [_('Screenshot'), 'camera-photo-symbolic'],
                    'blank': [_('Turn off screen'), 'video-display-symbolic'],
                },
            },
            {
                title: _('System'), key: 'system-order', ids: ITEM_IDS.system, withBack: true,
                names: {
                    'bluetooth': [_('Bluetooth'), 'bluetooth-active-symbolic'],
                    'dnd': [_('Do not disturb'), 'notifications-disabled-symbolic'],
                    'ip': [_('Show IP address'), 'network-wired-symbolic'],
                },
            },
            {
                title: _('Power'), key: 'power-order', ids: ITEM_IDS.power, withBack: true,
                names: {
                    'lock': [_('Lock screen'), 'system-lock-screen-symbolic'],
                    'suspend': [_('Suspend'), 'media-playback-pause-symbolic'],
                    'timer': [_('Shut down in…'), 'alarm-symbolic'],
                },
            },
        ];

        const chooser = new Adw.ComboRow({
            title: _('Ring'),
            model: Gtk.StringList.new(rings.map(r => r.title)),
        });
        const stack = new Gtk.Stack({transition_type: Gtk.StackTransitionType.CROSSFADE});
        rings.forEach((ring, i) => stack.add_named(this._orderEditor(settings, ring), String(i)));
        chooser.connect('notify::selected', () => {
            stack.visible_child_name = String(chooser.selected);
        });
        reset.connect('clicked', () => settings.reset(rings[chooser.selected].key));

        group.add(chooser);
        group.add(stack);
        return group;
    }

    // One ring seen from above, the front at the bottom. Drag to reorder, click to put in front.
    // withBack: the ring also has the "Back" item, always last and not movable.
    _orderEditor(settings, {key, ids, names, isOn = () => true, watch = [], withBack = false}) {
        const slots = ids.length + (withBack ? 1 : 0);
        const fixed = new Gtk.Fixed({
            width_request: ORDER_WIDTH,
            height_request: ORDER_HEIGHT,
            halign: Gtk.Align.CENTER,
            margin_top: 12,
        });

        // The ring line.
        const circle = new Gtk.DrawingArea({
            content_width: ORDER_WIDTH,
            content_height: ORDER_HEIGHT,
            can_target: false,
        });
        circle.set_draw_func((area, cr) => {
            const color = area.get_color();
            color.alpha = 0.3;
            Gdk.cairo_set_source_rgba(cr, color);
            cr.setLineWidth(2);
            cr.setDash([6, 6], 0);
            cr.arc(ORDER_CENTER_X, ORDER_CENTER_Y, ORDER_RADIUS, 0, 2 * Math.PI);
            cr.stroke();
            cr.$dispose();
        });
        fixed.put(circle, 0, 0);

        // Where you look from: the front of the ring.
        const viewer = new Gtk.Box({spacing: 6, css_classes: ['dim-label']});
        viewer.append(new Gtk.Image({icon_name: 'view-reveal-symbolic'}));
        viewer.append(new Gtk.Label({label: _('Front: what you see first'), css_classes: ['caption']}));
        const viewerRow = new Gtk.CenterBox({center_widget: viewer, width_request: ORDER_WIDTH, can_target: false});
        fixed.put(viewerRow, 0, ORDER_HEIGHT - 26);

        const position = slot => {
            const a = slot * 2 * Math.PI / slots;
            return [
                Math.round(ORDER_CENTER_X + ORDER_RADIUS * Math.sin(a) - BUBBLE_SIZE / 2),
                Math.round(ORDER_CENTER_Y + ORDER_RADIUS * Math.cos(a) - BUBBLE_SIZE / 2),
            ];
        };

        if (withBack) {
            const back = new Gtk.Box({
                width_request: BUBBLE_SIZE,
                height_request: BUBBLE_SIZE,
                css_classes: ['orbit-bubble', 'back'],
                tooltip_text: _('Back is always the last one'),
                can_target: true,
            });
            const content = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                spacing: 2,
                valign: Gtk.Align.CENTER,
                vexpand: true,
                hexpand: true,
            });
            content.append(new Gtk.Image({icon_name: 'go-previous-symbolic', pixel_size: 24}));
            content.append(new Gtk.Label({label: _('Back'), css_classes: ['caption']}));
            back.append(content);
            fixed.put(back, ...position(slots - 1));
        }

        const bubbles = new Map();      // id -> {widget, badge}
        const idOf = new Map();         // widget -> id
        for (const id of ids) {
            const [name, iconName] = names[id];
            const widget = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                valign: Gtk.Align.CENTER,
                width_request: BUBBLE_SIZE,
                height_request: BUBBLE_SIZE,
                css_classes: ['orbit-bubble'],
                tooltip_text: name,
            });
            widget.set_cursor_from_name('grab');
            const content = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                spacing: 2,
                valign: Gtk.Align.CENTER,
                vexpand: true,
            });
            content.append(new Gtk.Image({icon_name: iconName, pixel_size: 24}));
            content.append(new Gtk.Label({
                label: name,
                css_classes: ['caption'],
                ellipsize: Pango.EllipsizeMode.END,
                wrap: true,
                lines: 2,
                justify: Gtk.Justification.CENTER,
                max_width_chars: 10,
            }));
            const badge = new Gtk.Label({label: _('Start'), css_classes: ['caption', 'orbit-bubble-badge']});
            content.append(badge);
            widget.append(content);
            fixed.put(widget, 0, 0);
            bubbles.set(id, {widget, badge});
            idOf.set(widget, id);
        }

        // Puts each item in its place: the first one at the front (bottom),
        // the next ones going around the ring like they do in the launcher.
        const place = () => {
            const order = readOrder(settings, key, ids);
            const first = order.find(isOn);
            order.forEach((id, i) => {
                const {widget, badge} = bubbles.get(id);
                fixed.move(widget, ...position(i));
                const on = isOn(id);
                widget[on ? 'remove_css_class' : 'add_css_class']('off');
                widget[id === first ? 'add_css_class' : 'remove_css_class']('initial');
                badge.opacity = id === first ? 1 : 0;
            });
        };
        for (const name of [key, ...watch])
            settings.connect(`changed::${name}`, place);
        place();

        // Drag to move an item; a click without moving makes it the first one.
        let dragging = null;
        const gesture = new Gtk.GestureDrag();
        gesture.connect('drag-begin', (g, x, y) => {
            let widget = fixed.pick(x, y, Gtk.PickFlags.DEFAULT);
            while (widget && widget.get_parent() !== fixed)
                widget = widget.get_parent();
            const id = widget ? idOf.get(widget) : undefined;
            if (!id) {
                g.set_state(Gtk.EventSequenceState.DENIED);
                return;
            }
            const [startX, startY] = fixed.get_child_position(widget);
            widget.insert_before(fixed, null);      // draw it above the others
            dragging = {id, widget, startX, startY, moved: false};
        });
        gesture.connect('drag-update', (_g, dx, dy) => {
            if (!dragging)
                return;
            if (!dragging.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD)
                return;
            if (!dragging.moved) {
                dragging.moved = true;
                dragging.widget.set_cursor_from_name('grabbing');
            }
            fixed.move(dragging.widget, dragging.startX + dx, dragging.startY + dy);
        });
        gesture.connect('drag-end', (_g, dx, dy) => {
            if (!dragging)
                return;
            const {id, widget, startX, startY, moved} = dragging;
            dragging = null;
            widget.set_cursor_from_name('grab');

            const order = readOrder(settings, key, ids);
            let newOrder;
            if (moved) {
                // The place around the ring closest to where it was dropped.
                const cx = startX + dx + BUBBLE_SIZE / 2 - ORDER_CENTER_X;
                const cy = startY + dy + BUBBLE_SIZE / 2 - ORDER_CENTER_Y;
                const turn = ((Math.atan2(cx, cy) / (2 * Math.PI / slots)) % slots + slots) % slots;
                let slot = Math.round(turn) % slots;
                if (slot >= ids.length)     // dropped on "Back": go next to it, on the closer side
                    slot = turn > ids.length ? 0 : ids.length - 1;
                newOrder = order.filter(other => other !== id);
                newOrder.splice(slot, 0, id);
            } else {
                // Turn the ring so this one is in front, keeping the order around it.
                const i = order.indexOf(id);
                newOrder = [...order.slice(i), ...order.slice(0, i)];
            }
            settings.set_strv(key, newOrder);
            place();    // also snaps it back when the order did not change
        });
        fixed.add_controller(gesture);

        return fixed;
    }

    _appearanceGroup(settings, window) {
        const reset = new Gtk.Button({
            label: _('Restore defaults'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        const group = new Adw.PreferencesGroup({title: _('Appearance'), header_suffix: reset});

        const sound = new Adw.SwitchRow({title: _('Sound effect'), subtitle: _('A short click when the ring turns')});
        settings.bind('sound', sound, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(sound);

        const soundFile = this._soundFileRow(settings, window);
        sound.bind_property('active', soundFile, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        group.add(soundFile);

        group.add(this._colorRow(settings, 'text-color', _('Text color')));

        const fontButton = new Gtk.FontDialogButton({
            dialog: new Gtk.FontDialog(),
            level: Gtk.FontLevel.FAMILY,
            valign: Gtk.Align.CENTER,
        });
        const showFont = () => {
            const family = settings.get_string('font-family');
            fontButton.font_desc = Pango.FontDescription.from_string(family || 'Sans');
        };
        showFont();
        settings.connect('changed::font-family', showFont);
        fontButton.connect('notify::font-desc', () => {
            const family = fontButton.font_desc?.get_family() ?? '';
            if (family !== settings.get_string('font-family'))
                settings.set_string('font-family', family);
        });
        const fontRow = new Adw.ActionRow({title: _('Font')});
        fontRow.add_suffix(fontButton);
        group.add(fontRow);

        const outline = new Adw.SwitchRow({title: _('Outline'), subtitle: _('A line around the text and icons')});
        settings.bind('outline', outline, 'active', Gio.SettingsBindFlags.DEFAULT);
        group.add(outline);

        const outlineColor = this._colorRow(settings, 'outline-color', _('Outline color'));
        outline.bind_property('active', outlineColor, 'sensitive', GObject.BindingFlags.SYNC_CREATE);
        group.add(outlineColor);

        reset.connect('clicked', () => {
            for (const key of ['sound', 'sound-file', 'text-color', 'font-family', 'outline', 'outline-color'])
                settings.reset(key);
        });

        return group;
    }

    _soundFileRow(settings, window) {
        const row = new Adw.ActionRow({title: _('Sound file')});
        const show = () => {
            const path = settings.get_string('sound-file');
            row.subtitle = path
                ? GLib.markup_escape_text(GLib.path_get_basename(path), -1)
                : _('Default click');
        };
        show();
        settings.connect('changed::sound-file', show);

        const button = (iconName, tooltip, onClick) => {
            const b = new Gtk.Button({
                icon_name: iconName,
                tooltip_text: tooltip,
                valign: Gtk.Align.CENTER,
                css_classes: ['flat'],
            });
            b.connect('clicked', onClick);
            row.add_suffix(b);
        };

        button('document-open-symbolic', _('Choose a sound'), () => {
            const filter = new Gtk.FileFilter({name: _('Sound files')});
            for (const pattern of ['*.wav', '*.ogg', '*.oga'])
                filter.add_pattern(pattern);
            const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
            filters.append(filter);
            const dialog = new Gtk.FileDialog({title: _('Choose a sound'), filters, default_filter: filter});
            dialog.open(window, null, (_dialog, result) => {
                let file;
                try {
                    file = dialog.open_finish(result);
                } catch {
                    return;     // the dialog was cancelled
                }
                settings.set_string('sound-file', file.get_path() ?? '');
            });
        });

        button('media-playback-start-symbolic', _('Play'), () => {
            const path = settings.get_string('sound-file');
            const file = path ? Gio.File.new_for_path(path) : this.dir.get_child('sounds').get_child('click.wav');
            window._preview = Gtk.MediaFile.new_for_file(file);
            window._preview.play();
        });

        button('edit-undo-symbolic', _('Use the default click'), () => settings.reset('sound-file'));

        return row;
    }

    _colorRow(settings, key, title) {
        const button = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({with_alpha: false}),
            valign: Gtk.Align.CENTER,
        });
        const show = () => {
            const rgba = new Gdk.RGBA();
            if (rgba.parse(settings.get_string(key)))
                button.rgba = rgba;
        };
        show();
        settings.connect(`changed::${key}`, show);
        button.connect('notify::rgba', () => {
            const value = button.rgba.to_string();
            if (value !== settings.get_string(key))
                settings.set_string(key, value);
        });
        const row = new Adw.ActionRow({title});
        row.add_suffix(button);
        return row;
    }

    _commandsPage(settings) {
        const page = new Adw.PreferencesPage({
            title: _('Commands'),
            icon_name: 'utilities-terminal-symbolic',
        });

        for (let n = 1; n <= 4; n++) {
            const group = new Adw.PreferencesGroup({
                title: _('Command %d').format(n),
                description: n === 1
                    ? _('Empty commands are not shown. Examples: ssh user@server, htop, firefox')
                    : null,
            });

            const name = new Adw.EntryRow({title: _('Name')});
            settings.bind(`command-${n}-name`, name, 'text', Gio.SettingsBindFlags.DEFAULT);
            const command = new Adw.EntryRow({title: _('Command')});
            settings.bind(`command-${n}-command`, command, 'text', Gio.SettingsBindFlags.DEFAULT);
            const terminal = new Adw.SwitchRow({title: _('Run in a terminal')});
            settings.bind(`command-${n}-terminal`, terminal, 'active', Gio.SettingsBindFlags.DEFAULT);

            group.add(name);
            group.add(command);
            group.add(terminal);
            page.add(group);
        }
        return page;
    }
}
