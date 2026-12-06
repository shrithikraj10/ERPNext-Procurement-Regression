import assert from "node:assert/strict";
import type { Page } from "playwright";

export class LoginPage {
    private readonly locators;

    constructor(private readonly page: Page) {

        this.locators = {
            email: page.locator("#login_email:visible"),
            password: page.locator("#login_password:visible"),
            continueButton: page.getByRole("button", {name: "Continue", exact: true})
        };

    }

    async signIn(destinationPath: string) {
        const { BASE_URL: baseUrl, ERP_TRIAL_EMAIL: email, ERP_TRIAL_PASSWORD: password} = process.env;
        assert.ok(baseUrl, "BASE_URL must be configured");
        assert.ok(email, "ERP_TRIAL_EMAIL must be configured");
        assert.ok(password, "ERP_TRIAL_PASSWORD must be configured");

        const destination = new URL(destinationPath, baseUrl);
        await this.page.goto(destination.href);
        const login = new URL(this.page.url());
        assert.equal(login.origin + login.pathname, destination.origin + "/login", "Unexpected ERPNext login page");

        // Visual privacy only: keep the actual input value for authentication.
        await this.locators.email.evaluate(element => {
            element.style.setProperty("-webkit-text-security", "disc", "important");
            element.setAttribute("autocomplete", "off");
        });
        await this.locators.email.fill(email);
        await this.locators.password.fill(password);
        await this.locators.continueButton.click();
        await this.page.waitForURL(url => url.origin === destination.origin && url.pathname === destination.pathname, {
            timeout: 15_000
        });
    }
}