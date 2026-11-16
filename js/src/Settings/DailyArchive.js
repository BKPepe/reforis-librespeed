/*
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import React, { useEffect } from "react";

import { API_STATE, Switch, useAPIGet } from "foris";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";

import { at } from "./ScheduleFields";
import { STORAGE_ARCHIVE } from "./settingsData";
import API_URLs from "../API";

DailyArchive.propTypes = {
    archivePath: PropTypes.string.isRequired,
    storedPath: PropTypes.string.isRequired,
    setFormValue: PropTypes.func.isRequired,
    disabled: PropTypes.bool,
};

/* Daily averages outlive the raw history, which librespeed keeps in /tmp, only
 * on persistent storage. They are therefore offered once the Storage plugin
 * has put /srv on an external drive, which spares the router's flash. An
 * archive stored elsewhere, set in LuCI, can be switched off here and, until
 * that is saved, on again. The module takes no new path outside /srv. An archive
 * outside /srv is not on that drive, so only its path is told. */
export default function DailyArchive({
    archivePath,
    storedPath,
    setFormValue,
    disabled,
}) {
    const [storageState, getStorage] = useAPIGet(API_URLs.storage);
    useEffect(() => {
        getStorage();
    }, [getStorage]);

    if (
        storageState.state !== API_STATE.SUCCESS &&
        storageState.state !== API_STATE.ERROR
    ) {
        return null;
    }
    // Without an answer a stored archive is still shown.
    const storage =
        storageState.state === API_STATE.SUCCESS
            ? storageState.data
            : { installed: false, using_external: false };
    const kept = archivePath !== "";
    const path = archivePath || storedPath || STORAGE_ARCHIVE;

    let help;
    if (storage.using_external && path.startsWith("/srv/")) {
        help = _(
            "Each finished day is reduced to its averages and kept on the external drive, so it outlasts restarts and the raw history."
        );
    } else if (kept) {
        help = babel.format(_("Daily averages are kept in %(path)s."), {
            path,
        });
    }

    if (storage.using_external || kept || storedPath !== "") {
        return (
            <Switch
                label={_("Keep daily averages")}
                checked={kept}
                onChange={setFormValue((checked) =>
                    at(["history", "archive_path"], {
                        $set: checked ? path : "",
                    })
                )}
                disabled={disabled}
                helpText={help}
            />
        );
    }
    if (storage.installed) {
        return (
            <p className="form-text">
                {_(
                    "To keep daily averages across restarts, set up an external drive."
                )}{" "}
                <Link to="/storage">{_("Open the Storage plugin")}</Link>
            </p>
        );
    }
    return null;
}
