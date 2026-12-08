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
        page.add(this._appearanceGroup(settings, window));

        return page;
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
