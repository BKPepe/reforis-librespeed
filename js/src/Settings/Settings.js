/*
 * Copyright (C) 2019-2023 CZ.NIC z.s.p.o. (https://www.nic.cz/)
 *
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import React, { useCallback, useState } from "react";

import { ForisForm } from "foris";
import PropTypes from "prop-types";

import { validator } from "./settingsData";
import SettingsForm from "./SettingsForm";
import useChangedSettings from "./useChangedSettings";
import API_URLs from "../API";
import LibreSpeed from "../LibreSpeed";

Settings.propTypes = {
    ws: PropTypes.object.isRequired,
};

export default function Settings({ ws }) {
    // Counts saves. ForisForm wants a callback that keeps its identity.
    const [saves, setSaves] = useState(0);
    const { load, submit, saved } = useChangedSettings();
    const onSaved = useCallback(() => {
        saved();
        setSaves((n) => n + 1);
    }, [saved]);
    return (
        <LibreSpeed>
            <p className="text-muted">
                {_(
                    "More settings, such as the server or the protocol, are in the file /etc/config/librespeed. They can also be changed in LuCI once the package luci-app-librespeed is installed."
                )}
            </p>
            <ForisForm
                ws={ws}
                forisConfig={{
                    endpoint: API_URLs.config,
                    wsModule: "librespeed",
                    wsAction: "update_config",
                }}
                prepData={load}
                prepDataToSubmit={submit}
                validator={validator}
                postCallback={onSaved}
            >
                <SettingsForm saves={saves} />
            </ForisForm>
        </LibreSpeed>
    );
}
