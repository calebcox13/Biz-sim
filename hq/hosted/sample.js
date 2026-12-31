// Made-up records for looking around. They are never saved.
import { iso, addDays } from "./lib/dates.js";
import { runAction } from "./lib/actions.js";

export const emptyData = () => ({ clients: [], jobs: [], tasks: [], bills: [], money: [], goals: [], habits: [], chat: { jarvis: [], bot: [] } });

export function sampleData() {
  const store = { data: emptyData(), save() {} };
  const today = iso(), day = (n) => (n === null ? "" : addDays(today, n));
  const run = (name, args) => runAction(store, name, args);
  for (const [client, phone, address] of [["Marlow Dental", "555-0142", "412 Main St"], ["Priya Shah", "555-0187", "88 Alder Ln"], ["Coastline Realty", "555-0110", "1200 Bay Rd"], ["Harbor Gym", "555-0163", "9 Dock St"]]) run("add_client", { name: client, phone, address });
  for (const [client, service, status, on, time, price, address, repeatWeeks = 0] of [
    ["Marlow Dental", "Storefront, inside and out", "scheduled", 0, "08:30", 180, "", 4],
    ["Priya Shah", "Exterior, 26 panes, screens", "scheduled", 0, "10:30", 260, "", 12],
    ["Coastline Realty", "Exterior windows, two floors", "scheduled", 0, "14:00", 420, ""],
    ["Tom Beckett", "Gutters and exterior", "scheduled", 1, "09:00", 310, "7 Fern Ct"],
    ["Oak & Rye Cafe", "Storefront", "scheduled", 2, "07:00", 90, "301 Main St", 2],
    ["Harbor Gym", "Full glass front", "done", -3, "", 275, ""],
    ["Dana Wu", "Skylights", "done", -6, "", 150, "14 Elm St"],
    ["Hillside School", "Annual clean, 140 panes", "quote", 20, "", 1850, "2 Chapel Rd"],
    ["Marlow Dental", "Storefront", "paid", -2, "", 180, ""],
  ]) run("add_job", { client, service, status, date: day(on), time, price, address, repeatWeeks });
  for (const [title, area, due, priority = false] of [["Follow up on the Hillside School quote", "business", 0, true], ["Order squeegee rubber and scrub pads", "business", 2], ["Ask Priya for a review", "business", null], ["Book dentist", "personal", 3], ["Pick up dry cleaning", "personal", 0]]) run("add_task", { title, area, due: day(due), priority });
  for (const [name, amount, due, every, category, autopay = false] of [["Electric", 142.6, 0, "monthly", "Utilities"], ["Rent", 1650, 2, "monthly", "Housing"], ["Truck payment", 389, 6, "monthly", "Transport", true], ["Phones", 96, 9, "monthly", "Utilities", true], ["Car insurance", 540, 30, "quarterly", "Insurance"]]) run("add_bill", { name, amount, due: day(due), every, category, autopay });
  for (const [kind, what, amount, category, on] of [["income", "Paycheck draw", 2600, "Income", -3], ["expense", "Groceries", 212.4, "Groceries", -2], ["expense", "Diesel", 88, "Transport", -1], ["expense", "Dinner out", 74, "Eating out", 0]]) run("add_money", { kind, what, amount, category, date: day(on) });
  run("add_goal", { title: "Save for a second van", area: "money", start: 0, current: 3200, target: 9000, unit: "$", by: day(180) });
  run("add_goal", { title: "Get down to 185", area: "fitness", start: 204, current: 196.5, target: 185, unit: "lb", by: day(90) });
  run("add_goal", { title: "Finish the back deck", area: "home" });
  for (const [title, perWeek, days] of [["Lift", 3, [0, -2, -7, -9, -11]], ["Run", 2, [-1, -5]], ["Stretch", 7, [0, -1, -2]]]) {
    const { id } = run("add_habit", { title, perWeek });
    for (const n of days) run("check_habit", { id, date: day(n), done: true });
  }
  return store.data;
}
