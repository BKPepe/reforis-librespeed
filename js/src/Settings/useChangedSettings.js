/*
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import { useCallback, useRef } from "react";

import { changedSettings, prepData, prepDataToSubmit } from "./settingsData";

/* ForisForm's callbacks for a form that submits only what was changed in it.
 * What the page loaded is kept to compare with. What is sent is not known until
 * the save succeeds or the config is loaded again, so it is sent again after a
 * save that failed, or may have. */
export default function useChangedSettings() {
    const stored = useRef({});
    const sent = useRef({});

    const load = useCallback((config) => {
        const form = prepData(config);
        stored.current = prepDataToSubmit(form);
        // An answer to an earlier save comes too late to change this.
        sent.current = {};
        return form;
    }, []);

    const submit = useCallback((form) => {
        const changed = changedSettings(stored.current, prepDataToSubmit(form));
        const unknown = (settings) =>
            Object.keys(settings || {}).reduce(
                (all, key) => ({ ...all, [key]: undefined }),
                {}
            );
        stored.current = {
            ...stored.current,
            ...unknown(changed),
            history: { ...stored.current.history, ...unknown(changed.history) },
        };
        sent.current = changed;
        return changed;
    }, []);

    const saved = useCallback(() => {
        stored.current = {
            ...stored.current,
            ...sent.current,
            history: { ...stored.current.history, ...sent.current.history },
        };
    }, []);

    return { load, submit, saved };
}
