/*
 * Copyright (C) 2020 CZ.NIC z.s.p.o. (http://www.nic.cz/)
 *
 * This is free software, licensed under the GNU General Public License v3.
 * See /LICENSE for more information.
 */

import React from "react";

import { fireEvent, render, wait } from "foris/testUtils/customTestRender";
import { mockSetAlert } from "foris/testUtils/alertContextMock";
import mockAxios from "jest-mock-axios";

import API_URLs from "../../API";
import {
    config,
    idleStatus,
    links,
    result,
    runningStatus,
} from "../../__tests__/__fixtures__/librespeed";
import SpeedTest from "../SpeedTest";

function respond(url, data) {
    mockAxios.mockResponseFor({ url }, { data });
}

const resultCalls = () =>
    mockAxios.get.mock.calls.filter(([url]) => url === API_URLs.result).length;

const download = (mbps) => ({
    measurement: { ...result.measurement, download_mbps: mbps },
});

async function poll(status) {
    document.dispatchEvent(new Event("visibilitychange"));
    await wait(() => respond(API_URLs.status, status));
    // Lets the effects of the new status run.
    await new Promise((resolve) => setTimeout(resolve, 0));
}

const finishedAgain = {
    ...idleStatus,
    last_finished: idleStatus.last_finished + 60,
};

async function renderWith(status) {
    const utils = render(<SpeedTest />);
    respond(API_URLs.links, links);
    respond(API_URLs.config, config);
    respond(API_URLs.status, status);
    if (!status.running) {
        await wait(() => respond(API_URLs.result, result));
        await wait(() => utils.getByText("Last result"));
    }
    return utils;
}

describe("<SpeedTest />", () => {
    afterEach(() => {
        mockAxios.reset();
    });

    it("starts a measurement of the default interface", async () => {
        const { getByText, getByLabelText } = await renderWith(idleStatus);
        expect(getByLabelText("Interface").value).toBe("wan");
        expect(getByText("Last result")).toBeTruthy();
        fireEvent.click(getByText("Start"));
        expect(mockAxios.post).toHaveBeenCalledWith(
            API_URLs.start,
            { interface: "wan" },
            expect.anything()
        );
    });

    it("offers no second start until a status shows the first", async () => {
        const { getByText } = await renderWith(idleStatus);
        const start = getByText("Start").closest("button");
        fireEvent.click(start);
        // A run from elsewhere ends before the start is answered.
        await poll(finishedAgain);
        expect(start.disabled).toBe(true);
        respond(API_URLs.start, { started: true });
        await wait(() => expect(start.disabled).toBe(true));
        await wait(() => respond(API_URLs.status, { ...finishedAgain }));
        await wait(() => expect(start.disabled).toBe(false));
    });

    it("explains a refused start", async () => {
        const { getByText } = await renderWith(idleStatus);
        fireEvent.click(getByText("Start"));
        respond(API_URLs.start, {
            started: false,
            error: "already_running",
            message: "already running",
        });
        await wait(() =>
            expect(mockSetAlert).toBeCalledWith(
                "Another measurement is running. Wait for it to finish."
            )
        );
    });

    it("fetches the result of a run that ended between two polls", async () => {
        const { getByText } = await renderWith(idleStatus);
        expect(resultCalls()).toBe(1);
        document.dispatchEvent(new Event("visibilitychange"));
        respond(API_URLs.status, {
            ...idleStatus,
            last_finished: idleStatus.last_finished + 60,
        });
        await wait(() => expect(resultCalls()).toBe(2));
        expect(getByText("Last result")).toBeTruthy();
    });

    it("reads a result that could not be loaded again", async () => {
        const { getByText, queryByText } = await renderWith(idleStatus);
        await poll(finishedAgain);
        expect(resultCalls()).toBe(2);
        mockAxios.mockError(
            { response: { status: 500, headers: {} } },
            mockAxios.getReqByUrl(API_URLs.result)
        );
        await wait(() => getByText(/^The last result could not be loaded/));
        expect(getByText("Last result")).toBeTruthy();
        await poll({ ...finishedAgain });
        expect(resultCalls()).toBe(3);
        respond(API_URLs.result, download(777));
        await wait(() => getByText(/777/));
        expect(queryByText(/^The last result could not/)).toBeNull();
        await poll({ ...finishedAgain });
        expect(resultCalls()).toBe(3);
    });

    it("does not read the result when a run begins", async () => {
        await renderWith(idleStatus);
        await poll(runningStatus);
        expect(resultCalls()).toBe(1);
        await poll(finishedAgain);
        expect(resultCalls()).toBe(2);
    });

    it("reads the newest result after an answer that came late", async () => {
        const { getByText } = await renderWith(idleStatus);
        await poll(finishedAgain);
        await poll({
            ...finishedAgain,
            last_finished: finishedAgain.last_finished + 60,
        });
        expect(resultCalls()).toBe(2);
        respond(API_URLs.result, download(555));
        await wait(() => expect(resultCalls()).toBe(3));
        respond(API_URLs.result, download(777));
        await wait(() => getByText(/777/));
    });

    it("says that nothing was measured only once it knows", async () => {
        const { getByText, queryByText } = render(<SpeedTest />);
        respond(API_URLs.status, idleStatus);
        await wait(() => getByText("Failed measurements"));
        expect(queryByText(/^No measurement/)).toBeNull();
        await wait(() => respond(API_URLs.result, { measurement: null }));
        await wait(() => getByText(/^No measurement/));
    });

    it("keeps the chosen interface when it leaves the list", async () => {
        const { getByText, getByLabelText } = render(<SpeedTest />);
        const select = getByLabelText("Interface");
        respond(API_URLs.links, { ...links, links: ["wan", "wwan"] });
        respond(API_URLs.config, config);
        respond(API_URLs.status, idleStatus);
        await wait(() => expect(select.value).toBe("wan"));
        fireEvent.change(select, { target: { value: "wwan" } });
        document.dispatchEvent(new Event("visibilitychange"));
        respond(API_URLs.status, { ...idleStatus });
        await wait(() =>
            mockAxios.mockResponseFor({ url: API_URLs.links }, { data: links })
        );
        // lte is only in the second list.
        await wait(() => getByText("%(interface)s – down"));
        expect(select.value).toBe("wwan");
    });

    it("shows each interface's last failure", async () => {
        const { getByText } = await renderWith(idleStatus);
        expect(getByText("Failed measurements")).toBeTruthy();
        expect(getByText("lte")).toBeTruthy();
    });

    it("shows a running measurement and offers to stop it", async () => {
        const { getByText, container } = await renderWith(runningStatus);
        await wait(() => getByText("Stop"));
        expect(
            getByText("Download").closest("li").getAttribute("aria-current")
        ).toBe("step");
        // 6 % of the download stage: 10 + 45 * 0.06.
        expect(
            container
                .querySelector('[role="progressbar"]')
                .getAttribute("aria-valuenow")
        ).toBe("13");
        expect(getByText("Start").closest("button").disabled).toBe(true);
        fireEvent.click(getByText("Stop"));
        expect(mockAxios.post).toHaveBeenCalledWith(
            API_URLs.stop,
            undefined,
            expect.anything()
        );
        const posts = mockAxios.post.mock.calls.length;
        expect(getByText("Stop").closest("button").disabled).toBe(true);
        fireEvent.click(getByText("Stop"));
        expect(mockAxios.post.mock.calls.length).toBe(posts);
        // The run is still ending when the request is answered.
        respond(API_URLs.stop, { stopped: true });
        await poll({ ...runningStatus });
        expect(getByText("Stop").closest("button").disabled).toBe(true);
    });
});
