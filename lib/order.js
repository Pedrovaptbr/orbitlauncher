// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

// Order of the categories and of the items in each ring. Shared by the
// launcher and the preferences, so it imports nothing from GNOME Shell or GTK.

export const CATEGORY_IDS = ['sound', 'screen', 'system', 'commands', 'power'];

// The items of each category whose order can be changed (each has a "<category>-order" setting).
export const ITEM_IDS = {
    sound: ['output', 'volume-up', 'volume-down', 'mic'],
    screen: ['night-light', 'dark-style', 'screenshot', 'blank'],
    system: ['bluetooth', 'dnd', 'ip'],
    power: ['lock', 'suspend', 'timer'],
};

// The saved order, without unknown or repeated ids, and with any missing id at the end.
export function readOrder(settings, key = 'category-order', ids = CATEGORY_IDS) {
    const saved = settings.get_strv(key)
        .filter((id, i, list) => ids.includes(id) && list.indexOf(id) === i);
    return [...saved, ...ids.filter(id => !saved.includes(id))];
}

// The entries (each with an id) in the order saved in the "<category>-order" setting.
export function sortItems(settings, category, entries) {
    const order = readOrder(settings, `${category}-order`, ITEM_IDS[category]);
    return [...entries].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
