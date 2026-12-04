import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { lastDayOfMonth, startOfDay } from "date-fns";
import { BILL, DEBT, MONTHLY, ONE_TIME } from "../constants";
import type { Nvelope, Payment } from "../types";
import { cleanPaymentsForFirebase, randomUUID } from "../util/util";

const DEMO_BUDGET_NAME = "Sample budget";

function dueOnDayOfMonth(day: number, ref: Date): FirebaseFirestoreTypes.Timestamp {
  const year = ref.getFullYear();
  const month = ref.getMonth();
  const lastDay = lastDayOfMonth(new Date(year, month, 1)).getDate();
  const clamped = Math.min(day, lastDay);
  return firestore.Timestamp.fromDate(startOfDay(new Date(year, month, clamped)));
}

export type DemoSeedPayload = {
  budgetName: typeof DEMO_BUDGET_NAME;
  payPeriodInterval: typeof MONTHLY;
  envelopes: Nvelope[];
  payments: Record<string, unknown>[];
  totalSpendingBudget: number;
};

/** Example envelopes, bills, and debts anchored to the current calendar month. */
export function buildDemoSeedPayload(anchor: Date = new Date()): DemoSeedPayload {
  const rentDue = dueOnDayOfMonth(1, anchor);
  const envelopes: Nvelope[] = [
    { id: randomUUID(), name: "Groceries", total: 400, spent: 127.5, order: 0 },
    { id: randomUUID(), name: "Dining out", total: 150, spent: 42, order: 1 },
    { id: randomUUID(), name: "Gas", total: 120, spent: 65, order: 2 },
    { id: randomUUID(), name: "Fun money", total: 100, spent: 0, order: 3 },
    { id: randomUUID(), name: "Household", total: 200, spent: 88.25, order: 4 },
  ];

  const payments: Payment[] = [
    {
      id: randomUUID(),
      name: "Rent",
      type: BILL,
      amount: 1500,
      interval: MONTHLY,
      dueDate: rentDue,
      paidDates: [rentDue],
    },
    {
      id: randomUUID(),
      name: "Electric",
      type: BILL,
      amount: 92,
      interval: MONTHLY,
      dueDate: dueOnDayOfMonth(12, anchor),
      paidDates: [],
    },
    {
      id: randomUUID(),
      name: "Internet",
      type: BILL,
      amount: 65,
      interval: MONTHLY,
      dueDate: dueOnDayOfMonth(18, anchor),
      paidDates: [],
    },
    {
      id: randomUUID(),
      name: "Phone",
      type: BILL,
      amount: 78,
      interval: MONTHLY,
      dueDate: dueOnDayOfMonth(22, anchor),
      paidDates: [],
    },
    {
      id: randomUUID(),
      name: "Credit card",
      type: DEBT,
      amount: 85,
      total: 2840,
      originalTotal: 5000,
      interestRate: 22.9,
      interval: MONTHLY,
      dueDate: dueOnDayOfMonth(28, anchor),
      paidDates: [],
      paidAmounts: {},
    },
    {
      id: randomUUID(),
      name: "Student loan",
      type: DEBT,
      amount: 210,
      total: 12450,
      originalTotal: 18000,
      interestRate: 5.5,
      interval: MONTHLY,
      dueDate: dueOnDayOfMonth(15, anchor),
      paidDates: [],
      paidAmounts: {},
    },
    {
      id: randomUUID(),
      name: "Car registration",
      type: ONE_TIME,
      amount: 125,
      interval: ONE_TIME,
      dueDate: dueOnDayOfMonth(20, anchor),
      paidDates: [],
    },
  ];

  return {
    budgetName: DEMO_BUDGET_NAME,
    payPeriodInterval: MONTHLY,
    envelopes,
    payments: cleanPaymentsForFirebase(payments),
    totalSpendingBudget: 380.75,
  };
}