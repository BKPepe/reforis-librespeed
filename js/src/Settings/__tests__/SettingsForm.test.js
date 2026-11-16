/*
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import React from "react";

import { render } from "foris/testUtils/customTestRender";
import mockAxios from "jest-mock-axios";

import API_URLs from "../../API";
import { config } from "../../__tests__/__fixtures__/librespeed";
import { prepData } from "../settingsData";
import SettingsForm from "../SettingsForm";

describe("<SettingsForm />", () => {
    afterEach(() => {
        mockAxios.reset();
    });

    it("offers the stored archive again after it was switched off", async () => {
        const form = prepData(config);
        const { findByText } = render(
            <SettingsForm
                formData={{
                    ...form,
                    stored_archive_path: "/mnt/data/daily.jsonl",
                }}
                setFormValue={() => () => undefined}
            />
        );
        mockAxios.mockResponseFor(
            { url: API_URLs.storage },
            { data: { installed: true, using_external: false } }
        );
        expect(await findByText("Keep daily averages")).toBeTruthy();
    });
});
