import { describe, it, expect } from "vitest";
import { parseTournament } from "./parser.mjs";

const el = (text, spots = null, hasButton = true) => ({
  innerText: text,
  spots,
  hasButton,
});

describe("parseTournament", () => {
  describe("basic parsing", () => {
    it("parses a standard tournament", () => {
      const result = parseTournament(
        el(
          "P100 lun. 10 jan. 18h00-20h00 4 places restantes homme",
          "4 places restantes",
        ),
        "testclub",
      );
      expect(result).toMatchSnapshot();
    });

    it("parses a weekend tournament", () => {
      const result = parseTournament(
        el(
          "P250 sam. 15 jan. 14h00-16h00 2 places restantes homme",
          "2 places restantes",
        ),
        "testclub",
      );
      expect(result).toMatchSnapshot();
    });

    it("parses a full tournament (no spots)", () => {
      const result = parseTournament(
        el("P100 mar. 12 jan. 20h00-22h00 homme", null, false),
        "testclub",
      );
      expect(result).toMatchSnapshot();
    });
  });

  describe("level extraction", () => {
    it("extracts P50 level", () => {
      const result = parseTournament(
        el("P50 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.level).toBe("P50");
    });

    it("extracts P100 level", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.level).toBe("P100");
    });

    it("extracts P250 level", () => {
      const result = parseTournament(
        el("P250 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.level).toBe("P250");
    });

    it("handles missing level", () => {
      const result = parseTournament(el("lun. 10 jan. 18h00 homme"), "test");
      expect(result.level).toBe(null);
    });

    it("handles level with space", () => {
      const result = parseTournament(
        el("P 100 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.level).toBe("P100");
    });

    it("extracts level when category letter is glued to the number", () => {
      const result = parseTournament(
        el("TOURNOIS AOÛT P 250H FLORIAN CANO ven. 7 Août 18h00-23h30 homme"),
        "test",
      );
      expect(result.level).toBe("P250");
    });

    it("normalizes lowercase level to uppercase", () => {
      const result = parseTournament(
        el("p100 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.level).toBe("P100");
    });
  });

  describe("category detection", () => {
    it("detects homme category", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00 homme"),
        "test",
      );
      expect(result.category).toBe("homme");
    });

    it("detects femme category", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00 femme"),
        "test",
      );
      expect(result.category).toBe("femme");
    });

    it("detects mixte category", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00 mixte"),
        "test",
      );
      expect(result.category).toBe("mixte");
    });

    it("detects mixte when MXT is glued to the level (P100MXT)", () => {
      const result = parseTournament(
        el("TOURNOIS DE JANVIER P 100MXT BENJAMIN sam. 16 Janv. 12h00-16h30"),
        "test",
      );
      expect(result.category).toBe("mixte");
    });

    it("detects mixte category from MXT abbreviation", () => {
      const result = parseTournament(
        el("TOURNOIS AOÛT P 100 MXT FLORIAN CANO ven. 28 Août 18h00-23h30"),
        "test",
      );
      expect(result.category).toBe("mixte");
    });

    it("defaults to homme when no category", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.category).toBe("homme");
    });
  });

  describe("nocturne detection", () => {
    it("detects nocturne by time >= 18h", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00-20h00"),
        "test",
      );
      expect(result.isNocturne).toBe(true);
    });

    it("detects nocturne by with 'nocture' keyword", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 14h00 nocturne"),
        "test",
      );
      expect(result.isNocturne).toBe(true);
    });

    it("detects nocturne by with 'soirée/soiree' keyword", () => {
      const result1 = parseTournament(
        el("P100 lun. 10 jan. 14h00 soirée"),
        "test",
      );
      const result2 = parseTournament(
        el("P100 lun. 10 jan. 14h00 soiree"),
        "test",
      );
      expect(result1.isNocturne).toBe(true);
      expect(result2.isNocturne).toBe(true);
    });

    it("not nocturne for daytime", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 14h00-16h00"),
        "test",
      );
      expect(result.isNocturne).toBe(false);
    });
  });

  describe("age group detection", () => {
    it("detects +45 age group", () => {
      const result = parseTournament(el("P100 +45 lun. 10 jan. 18h00"), "test");
      expect(result.ageGroup).toBe("+45");
    });

    it("detects +35 age group", () => {
      const result = parseTournament(el("P100 +35 lun. 10 jan. 18h00"), "test");
      expect(result.ageGroup).toBe("+35");
    });

    it("handles + with space before number", () => {
      const result = parseTournament(
        el("P100 + 45 lun. 10 jan. 18h00"),
        "test",
      );
      expect(result.ageGroup).toBe("+45");
    });

    it("returns null when no age group", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.ageGroup).toBe(null);
    });
  });

  describe("youth group detection", () => {
    it("detects U14 youth group", () => {
      const result = parseTournament(el("P100 U14 lun. 10 jan. 18h00"), "test");
      expect(result.youthGroup).toBe("U14");
    });

    it("detects U16 youth group", () => {
      const result = parseTournament(el("P100 U16 lun. 10 jan. 18h00"), "test");
      expect(result.youthGroup).toBe("U16");
    });

    it("handles lowercase u", () => {
      const result = parseTournament(el("P100 u14 lun. 10 jan. 18h00"), "test");
      expect(result.youthGroup).toBe("U14");
    });

    it("handles U with space before number", () => {
      const result = parseTournament(
        el("P100 U 14 lun. 10 jan. 18h00"),
        "test",
      );
      expect(result.youthGroup).toBe("U14");
    });

    it("returns null when no youth group", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.youthGroup).toBe(null);
    });
  });

  describe("waitlist detection", () => {
    it("detects waitlist tournament", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00 liste d'attente"),
        "test",
      );
      expect(result.isWaitlist).toBe(true);
    });

    it("not waitlist by default", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.isWaitlist).toBe(false);
    });
  });

  describe("stage detection", () => {
    it("detects stage event", () => {
      const result = parseTournament(
        el("Stage P100 lun. 10 jan. 18h00"),
        "test",
      );
      expect(result.isStage).toBe(true);
    });

    it("detects stage case-insensitively", () => {
      const result = parseTournament(
        el("STAGE P100 lun. 10 jan. 18h00"),
        "test",
      );
      expect(result.isStage).toBe(true);
    });

    it("not stage by default", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.isStage).toBe(false);
    });
  });

  describe("spots parsing", () => {
    it("parses single digit spots", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", "4 places restantes"),
        "test",
      );
      expect(result.spots).toBe(4);
    });

    it("parses double digit spots", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", "12 places restantes"),
        "test",
      );
      expect(result.spots).toBe(12);
    });

    it("handles singular place", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", "1 place restante"),
        "test",
      );
      expect(result.spots).toBe(1);
    });

    it("parses spots with parenthesis", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", "1 place(s) restante(s)"),
        "test",
      );
      expect(result.spots).toBe(1);
    });

    it("returns 0 when no spots mentioned", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", null),
        "test",
      );
      expect(result.spots).toBe(0);
      expect(result.isFull).toBe(true);
    });

    it("returns 0 when no button present", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00", "4 places restantes", false),
        "test",
      );
      expect(result.spots).toBe(0);
      expect(result.isFull).toBe(true);
    });
  });

  describe("date/month parsing", () => {
    it("parses July date", () => {
      const result = parseTournament(
        el("P100 Sam. 4 Juil. 17h30-23h59", "6 place(s) restante(s)"),
        "toppadel",
      );
      expect(result.dayOfWeek).toBe("samedi");
      expect(result.date).toBe("4 Juil.");
    });

    it("parses August date with accented month (Août)", () => {
      const result = parseTournament(
        el("P100 Lun. 3 Août 07h30-12h00", "4 place(s) restante(s)"),
        "toppadel",
      );
      expect(result.dayOfWeek).toBe("lundi");
      expect(result.date).toBe("3 Août");
    });

    it("parses accented abbreviated month (Déc.)", () => {
      const result = parseTournament(
        el("P250 Ven. 12 Déc. 18h00-20h00", "2 place(s) restante(s)"),
        "toppadel",
      );
      expect(result.dayOfWeek).toBe("vendredi");
      expect(result.date).toBe("12 Déc.");
    });
  });

  describe("day mapping", () => {
    it("maps lun. to lundi", () => {
      const result = parseTournament(el("P100 lun. 10 jan. 18h00"), "test");
      expect(result.dayOfWeek).toBe("lundi");
    });

    it("maps sam. to samedi", () => {
      const result = parseTournament(el("P100 sam. 10 jan. 18h00"), "test");
      expect(result.dayOfWeek).toBe("samedi");
    });

    it("maps dim. to dimanche", () => {
      const result = parseTournament(el("P100 dim. 10 jan. 18h00"), "test");
      expect(result.dayOfWeek).toBe("dimanche");
    });
  });

  describe("ID generation", () => {
    it("generates unique ID with date, level, time (no subdomain)", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00-20h00"),
        "myclub",
      );
      expect(result.id).toBe("lun.10jan.-P100-18h00-20h00");
    });

    it("same ID for same tournament across subdomains", () => {
      const result1 = parseTournament(
        el("P100 lun. 10 jan. 18h00-20h00"),
        "club1",
      );
      const result2 = parseTournament(
        el("P100 lun. 10 jan. 18h00-20h00"),
        "club2",
      );
      expect(result1.id).toBe(result2.id);
    });

    it("does not add suffix for waitlist (handled by storage)", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 18h00-20h00 liste d'attente"),
        "myclub",
      );
      expect(result.id).toBe("lun.10jan.-P100-18h00-20h00");
      expect(result.isWaitlist).toBe(true);
    });
  });

  describe("real-world examples", () => {
    it("parses complex tournament text", () => {
      const result = parseTournament(
        el(
          `
        Tournoi P100
        lun. 20 jan.
        18h00-20h00
        homme
        6 places restantes
      `,
          "6 places restantes",
        ),
        "toulousepadelclub",
      );
      expect(result).toMatchSnapshot();
    });

    it("parses senior women tournament", () => {
      const result = parseTournament(
        el(
          "P250 femme +45 ven. 25 jan. 14h00-16h00 2 places restantes",
          "2 places restantes",
        ),
        "acepadelclub",
      );
      expect(result).toMatchSnapshot();
    });

    it("parses waitlist tournament", () => {
      const result = parseTournament(
        el("P100 lun. 10 jan. 20h00-22h00 homme liste d'attente", null, false),
        "toppadel",
      );
      expect(result).toMatchSnapshot();
    });

    it("parses a real life tournament", () => {
      const result = parseTournament(
        el(
          "PADEL HOMME 0,00 € / P LISTE ATTENTE TOURNOIS LISTE D ATTENTE P 250 H FLORIAN CANO  Sam. 17 Janv.  19h30 - 23h30  6 place(s) restante(s)  Je m'inscris",
          "6 place(s) restante(s)",
        ),
        "testclub",
      );
      expect(result).toMatchSnapshot();
    });
  });
});
