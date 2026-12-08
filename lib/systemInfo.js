// SPDX-License-Identifier: GPL-2.0-or-later
// SPDX-FileCopyrightText: 2026 pedrovaptbr

import {gettext as _} from 'resource:///org/gnome/shell/extensions/extension.js';

import {listDir, readFile} from './utils.js';

const TEMPERATURE_SENSORS = ['k10temp', 'coretemp', 'zenpower', 'cpu_thermal', 'acpitz'];

// CPU, memory, temperature and battery, read from /proc and /sys.
export class SystemInfo {
    constructor() {
        this._lastCpu = null;
        this._tempPath = undefined;
        this._batteryPath = undefined;
    }

    async _findSensors() {
        if (this._tempPath !== undefined)
            return;
        this._tempPath = null;
        let best = TEMPERATURE_SENSORS.length;
        for (const hwmon of await listDir('/sys/class/hwmon')) {
            const rank = TEMPERATURE_SENSORS.indexOf(await readFile(`/sys/class/hwmon/${hwmon}/name`));
            if (rank >= 0 && rank < best) {
                best = rank;
                this._tempPath = `/sys/class/hwmon/${hwmon}/temp1_input`;
            }
        }
        const batteries = (await listDir('/sys/class/power_supply')).filter(n => n.startsWith('BAT'));
        this._batteryPath = batteries.length ? `/sys/class/power_supply/${batteries[0]}` : null;
    }

    async describe() {
        await this._findSensors();

        const fields = (await readFile('/proc/stat')).split('\n')[0].split(/\s+/).slice(1).map(Number);
        const total = fields.reduce((a, b) => a + b, 0);
        const idle = fields[3] + fields[4];
        let cpu = 0;
        if (this._lastCpu && total > this._lastCpu[0])
            cpu = 100 * (1 - (idle - this._lastCpu[1]) / (total - this._lastCpu[0]));
        this._lastCpu = [total, idle];

        const mem = {};
        for (const line of (await readFile('/proc/meminfo')).split('\n'))
            mem[line.split(':')[0]] = parseInt(line.split(/\s+/)[1]);
        const gib = kib => kib / 1048576;

        const parts = [
            `CPU ${Math.round(cpu).toString().padStart(3)}%`,
            `RAM ${gib(mem.MemTotal - mem.MemAvailable).toFixed(1)}/${Math.round(gib(mem.MemTotal))} GB`,
        ];
        if (this._tempPath) {
            const milli = parseInt(await readFile(this._tempPath));
            if (!isNaN(milli))
                parts.push(`${Math.round(milli / 1000)}°C`);
        }
        if (this._batteryPath) {
            const capacity = await readFile(`${this._batteryPath}/capacity`);
            const status = await readFile(`${this._batteryPath}/status`);
            if (capacity) {
                const charging = status === 'Charging' ? ' ⚡' : '';
                parts.push(_('Battery %s%%').format(capacity) + charging);
            }
        }
        return parts.join('   ·   ');
    }
}
