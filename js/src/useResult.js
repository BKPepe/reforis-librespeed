/*
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { API_STATE, useAPIGet } from "foris";

import API_URLs from "./API";

/* The last result, read again once an idle status shows another last_finished
 * than the result was read for. A running status has none, so it brings
 * nothing. One request at a time, so an older answer never overwrites a newer
 * one. A read that fails is tried again with the next idle status, and the
 * last good result stays meanwhile. The result is undefined until the first
 * answer, and null when nothing has been measured. */
export default function useResult(status) {
    const [getState, get] = useAPIGet(API_URLs.result);
    const [result, setResult] = useState(undefined);
    const [failed, setFailed] = useState(false);
    const inFlight = useRef(false);
    // The last_finished to read the result for, the one asked for and the one
    // read. Null is none yet, undefined is a status without a finished run.
    const wanted = useRef(null);
    const asked = useRef(null);
    const read = useRef(null);

    const request = useCallback(() => {
        if (inFlight.current || read.current === wanted.current) {
            return;
        }
        inFlight.current = true;
        asked.current = wanted.current;
        get();
    }, [get]);

    useEffect(() => {
        if (status && !status.running) {
            wanted.current = status.last_finished;
            request();
        }
    }, [status, request]);

    useEffect(() => {
        if (
            getState.state !== API_STATE.SUCCESS &&
            getState.state !== API_STATE.ERROR
        ) {
            return;
        }
        inFlight.current = false;
        const ok = getState.state === API_STATE.SUCCESS;
        if (ok) {
            read.current = asked.current;
            setResult(getState.data.measurement);
        }
        setFailed(!ok);
        // Another run finished meanwhile.
        if (asked.current !== wanted.current) {
            request();
        }
    }, [getState, request]);

    return { result, failed };
}
