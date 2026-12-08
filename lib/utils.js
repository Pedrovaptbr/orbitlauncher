// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.DBusConnection.prototype, 'call');

const decoder = new TextDecoder();

export async function readFile(path) {
    try {
        const [bytes] = await Gio.File.new_for_path(path).load_contents_async(null);
        return decoder.decode(bytes).trim();
    } catch {
        return '';
    }
}

export async function listDir(path) {
    try {
        const enumerator = await Gio.File.new_for_path(path).enumerate_children_async(
            'standard::name', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null);
        const names = [];
        let infos;
        while ((infos = await enumerator.next_files_async(50, GLib.PRIORITY_DEFAULT, null)).length) {
            for (const info of infos)
                names.push(info.get_name());
        }
        return names;
    } catch {
        return [];
    }
}

export function callLogind(method, params = null, iface = 'org.freedesktop.login1.Manager') {
    return Gio.DBus.system.call('org.freedesktop.login1', '/org/freedesktop/login1',
        iface, method, params, null, Gio.DBusCallFlags.NONE, -1, null);
}

export function setStyleClass(actor, name, enabled) {
    if (enabled)
        actor.add_style_class_name(name);
    else
        actor.remove_style_class_name(name);
}
