import { login } from "./login.mjs";
import { parseTournament } from "./parser.mjs";
import { sendAdminNotification } from "../email/admin.mjs";

/**
 * Scrape tournaments for a given subdomain
 * @param {import("puppeteer-core").Browser} browser
 * @param {string} subdomain
 * @returns {Promise<import("./parser.mjs").Tournament[]>}
 */
export async function scrapeTournaments(browser, subdomain) {
  const page = await browser.newPage();

  // Headless Chromium ignores --lang. --accept-lang controls the browser
  // language and request headers; this CDP override controls Intl's locale.
  const client = await page.createCDPSession();
  await client.send("Emulation.setLocaleOverride", { locale: "fr-FR" });

  try {
    const baseUrl = await login(page, subdomain);

    console.log(`[${subdomain}] Go to events page`);
    await page.goto(`${baseUrl}/appli/Évènements`);

    await page.waitForSelector(
      "app-evenements .w-100.contain app-input-search",
    );

    await selectPadelActivity(page, subdomain);

    const tournamentsDivs = await page.$$(
      "app-evenements .w-100.contain app-input-search ~ div.mb-20",
    );

    if (tournamentsDivs.length === 0) {
      console.log(`[${subdomain}] No tournament divs found`);
      await sendAdminNotification(
        `[Check Tournaments] No tournaments found on ${subdomain}`,
        `<p>No tournament elements found on <strong>${subdomain}</strong>. The selector may have changed.</p>`,
      );
    }

    const tournaments = await Promise.all(
      tournamentsDivs.map(async (tournamentDiv) => {
        try {
          const elementData = await tournamentDiv.evaluate((el) => {
            if (!el) return null;
            return {
              innerText: el.innerText || "",
              spots:
                el.querySelector("div.fd-column.ai-end > p")?.innerText || null,
              hasButton: el.querySelector("div.fl.jc-center .button") !== null,
            };
          });
          if (!elementData) return null;
          return parseTournament(elementData, subdomain);
        } catch (error) {
          console.error(`[${subdomain}] Error parsing tournament:`, error);
          return null;
        }
      }),
    ).then((results) => results.filter(Boolean));

    console.log(`[${subdomain}] Found ${tournaments.length} tournaments`);
    return tournaments;
  } catch (error) {
    console.error(`[${subdomain}] Scraping failed:`, error);
    throw error;
  } finally {
    await page.close();
  }
}

/**
 * Some clubs (e.g. the-country-club) host several activities and default to
 * another one (Yoga). If the filters offer an activity choice, select Padel.
 * Clubs without that option are left untouched. Never throws.
 * @param {import("puppeteer-core").Page} page
 * @param {string} subdomain
 */
async function selectPadelActivity(page, subdomain) {
  try {
    const filtersButton = await page.$(
      "app-evenements > div > app-header > div > div > span.shape-container.shape-rounded.bg-c-white-15.txt-c-white.mr-10",
    );
    if (!filtersButton) {
      console.log(`[${subdomain}] No filters button, skipping activity filter`);
      return;
    }
    await filtersButton.click();
    await page.waitForSelector("app-events-filters", { timeout: 5000 });

    // Radio inputs are visually hidden, so click their <label>.
    const selected = await page.evaluate(() => {
      const labels = [
        ...document.querySelectorAll(
          'app-events-filters label.radio-control:has(input[name="sportRadio"])',
        ),
      ];
      const padel = labels.find((l) => /padel/i.test(l.innerText));
      if (!padel) return labels.length > 0 ? "no-padel" : "no-activities";
      padel.click();
      return "selected";
    });

    if (selected !== "selected") {
      console.log(`[${subdomain}] Activity filter: ${selected}`);
    } else {
      console.log(`[${subdomain}] Activity filter: Padel selected`);
    }

    // Apply the filters ("Valider") and let the list reload.
    await page.evaluate(() => {
      const button = [
        ...document.querySelectorAll("app-events-filters button"),
      ].find((b) => /valider/i.test(b.innerText));
      button?.click();
    });
    if (selected === "selected") {
      await page.waitForSelector(
        "app-evenements .w-100.contain app-input-search ~ div.mb-20",
        { timeout: 15000 },
      );
    }
  } catch (error) {
    console.error(`[${subdomain}] Could not set activity filter:`, error);
  }
}
