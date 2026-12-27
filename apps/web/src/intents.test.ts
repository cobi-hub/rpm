import type { StaffMember } from "@rpm/core";
import { describe, expect, it } from "vitest";
import { matchPeople, readIntent } from "./intents.js";

const p = (name: string): StaffMember => ({ id: name, name, roles: [], availableDays: [], maxWeeklyHours: 40, active: true });
const team = [p("Juan M."), p("José Ruiz"), p("John Park"), p("Ana R."), p("Ana T.")];

describe("saying what you need", () => {
  it("opens Juan's write-up however it is said", () => {
    for (const s of ["I need to write up Juan", "I need to write up Juan.", "write-up for juan", "I need to write Juan up", "Can you write up Juan please"]) {
      expect(readIntent(s, team), s).toMatchObject({ kind: "writeup", name: "Juan M." });
    }
    expect(readIntent("I need to write up Juan", team)).toMatchObject({ details: "" });
  });
  it("keeps what happened", () => {
    expect(readIntent("Write up Juan, he was forty minutes late on Friday", team)).toMatchObject({ name: "Juan M.", details: "he was forty minutes late on Friday" });
  });
  it("uses a name that isn't on the team, and asks when nobody is named or two match", () => {
    expect(readIntent("write up Marcus", team)).toMatchObject({ name: "Marcus", people: [] });
    expect(readIntent("Write up Marcus because he left early", team)).toMatchObject({ name: "Marcus", details: "because he left early" });
    expect(readIntent("I need to write someone up", team)).toMatchObject({ name: "", people: [] });
    expect(readIntent("write up Ana", team)).toMatchObject({ name: "Ana", people: [{ name: "Ana R." }, { name: "Ana T." }] });
  });
  it("forgives accents and one wrong letter", () => {
    expect(matchPeople("Jose", team).map((x) => x.name)).toEqual(["José Ruiz"]);
    expect(matchPeople("Jon", team).map((x) => x.name)).toEqual(["John Park"]);
    expect(matchPeople("Zed", team)).toEqual([]);
  });
  it("opens someone's file", () => {
    for (const s of ["Show me Juan", "Open Juan's file", "Pull up José", "look up John's full file"]) expect(readIntent(s, team), s).toMatchObject({ kind: "person" });
    expect(readIntent("Open Ana's file", team)).toBeNull();
    expect(readIntent("show me the schedule", team)).toEqual({ kind: "go", screen: "schedule" });
    expect(readIntent("create a budget", team)).toEqual({ kind: "go", screen: "budget" });
  });
  it("goes to screens, and leaves questions to Claude", () => {
    expect(readIntent("Schedule my team", team)).toEqual({ kind: "go", screen: "schedule" });
    expect(readIntent("take me to the budget", team)).toEqual({ kind: "go", screen: "budget" });
    expect(readIntent("show me the write-ups", team)).toEqual({ kind: "go", screen: "writeups" });
    expect(readIntent("add a new person", team)).toEqual({ kind: "add" });
    for (const s of ["How do I schedule my team?", "who is in overtime", "fill next week's schedule", "How do I write up Juan?", "add Marcus to the team"]) expect(readIntent(s, team), s).toBeNull();
  });
});
