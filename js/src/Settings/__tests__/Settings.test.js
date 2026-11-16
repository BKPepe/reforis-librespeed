/*
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import React from "react";

import { WebSockets } from "foris";
import { fireEvent, render, wait } from "foris/testUtils/customTestRender";
import mockAxios from "jest-mock-axios";

import { config, links } from "../../__tests__/__fixtures__/librespeed";
import API_URLs from "../../API";
import Settings from "../Settings";

async function renderSettings(stored = config) {
    const ws = new WebSockets();
    const utils = render(<Settings ws={ws} />);
    mockAxios.mockResponseFor({ url: API_URLs.config }, { data: stored });
    await wait(() => utils.getByLabelText("Keep results for"));
    return { ...utils, ws };
}

const keeping = (days) => ({
    ...config,
    history: { ...config.history, retention_days: days },
});

/* The module tells every open page about a save, and each loads it again. */
async function reload({ ws, getByLabelText }, stored) {
    ws.dispatch({ module: "librespeed", action: "update_config", data: {} });
    await wait(() =>
        mockAxios.mockResponseFor(
            { url: API_URLs.config, method: "get" },
            { data: stored }
        )
    );
    await wait(() =>
        expect(getByLabelText("Keep results for").value).toBe(
            String(stored.history.retention_days)
        )
    );
}

const save = ({ container }) => {
    fireEvent.submit(container.querySelector("form"));
    const { calls } = mockAxios.post.mock;
    return calls[calls.length - 1][1];
};

const keepFor = ({ getByLabelText }, days) =>
    fireEvent.change(getByLabelText("Keep results for"), {
        target: { value: days },
    });

const saved = async ({ getByText }) => {
    mockAxios.mockResponseFor(
        { url: API_URLs.config, method: "post" },
        { data: { result: true } }
    );
    await wait(() => getByText("Save"));
};

const failSave = async ({ getByText }) => {
    mockAxios.mockError(
        { response: { status: 500, headers: {} } },
        mockAxios.getReqMatching({ url: API_URLs.config, method: "post" })
    );
    await wait(() => getByText("Save"));
};

describe("<Settings />", () => {
    afterEach(() => {
        mockAxios.reset();
    });

    it("sends only the setting that was changed", async () => {
        const page = await renderSettings();
        keepFor(page, "90");
        expect(save(page)).toEqual({ history: { retention_days: 90 } });
    });

    it("sends a value changed back after a save", async () => {
        const page = await renderSettings();
        keepFor(page, "90");
        save(page);
        await saved(page);
        keepFor(page, "30");
        expect(save(page)).toEqual({ history: { retention_days: 30 } });
    });

    it("sends a change again after a save that failed", async () => {
        const page = await renderSettings();
        keepFor(page, "90");
        save(page);
        await failSave(page);
        expect(save(page)).toEqual({ history: { retention_days: 90 } });
    });

    it("sends a value changed back after a save that failed", async () => {
        // The router may have saved it all the same.
        const page = await renderSettings();
        keepFor(page, "90");
        save(page);
        await failSave(page);
        keepFor(page, "30");
        expect(save(page)).toEqual({ history: { retention_days: 30 } });
    });

    it("sends the interface changed back after a save that failed", async () => {
        const page = await renderSettings();
        mockAxios.mockResponseFor({ url: API_URLs.links }, { data: links });
        const select = page.getByLabelText("Default interface");
        await wait(() => expect(select.options.length).toBe(2));
        fireEvent.change(select, { target: { value: "lte" } });
        expect(save(page)).toEqual({ interface: "lte" });
        await failSave(page);
        fireEvent.change(select, { target: { value: "wan" } });
        expect(save(page)).toEqual({ interface: "wan" });
    });

    it("compares with the settings loaded last", async () => {
        const page = await renderSettings();
        await reload(page, keeping(90));
        expect(save(page)).toEqual({});
        await saved(page);
        keepFor(page, "30");
        expect(save(page)).toEqual({ history: { retention_days: 30 } });
    });

    it("keeps what was loaded when a save is answered late", async () => {
        const page = await renderSettings();
        keepFor(page, "90");
        save(page);
        await reload(page, keeping(7));
        await saved(page);
        keepFor(page, "90");
        expect(save(page)).toEqual({ history: { retention_days: 90 } });
    });

    it("keeps the place of the archive after a save that failed", async () => {
        const path = "/srv/other.jsonl";
        const page = await renderSettings({
            ...config,
            history: { ...config.history, archive_path: path },
        });
        mockAxios.mockResponseFor(
            { url: API_URLs.storage },
            { data: { installed: true, using_external: true } }
        );
        await wait(() => page.getByLabelText("Keep daily averages"));
        fireEvent.click(page.getByLabelText("Keep daily averages"));
        expect(save(page)).toEqual({ history: { archive_path: "" } });
        await failSave(page);
        fireEvent.click(page.getByLabelText("Keep daily averages"));
        expect(save(page)).toEqual({ history: { archive_path: path } });
    });

    it("sends the whole list of the schedules when one was removed", async () => {
        const page = await renderSettings();
        fireEvent.click(page.getByText("Remove"));
        expect(save(page)).toEqual({ interface_schedules: [] });
    });

    it("sends nothing that was not changed", async () => {
        const page = await renderSettings();
        expect(save(page)).toEqual({});
    });
});
