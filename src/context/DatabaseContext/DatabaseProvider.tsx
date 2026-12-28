import { DatabaseContext } from "./DatabaseContext";
import { useEffect, useRef, useState } from "react";
import {
  type Backup,
  type Nvelope,
  type Interval,
  type Payment,
} from "../../types";
import { useAuth } from "../AuthContext/useAuth";
import { useBudget } from "../BudgetContext/useBudget";
import { roundDollars } from "../../util/bankStyleMoney";
import auth from "@react-native-firebase/auth";
import firestore from "@react-native-firebase/firestore";
import { isFirestorePermissionDenied } from "../../firebase/firestoreErrors";
import { reportError } from "../../util/errorLogger";
import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { isSnowballPayment } from "../../util/paymentUtils";
import { cleanPaymentsForFirebase } from "../../util/util";
import { SPLIT } from "../../constants";

type Timestamp = FirebaseFirestoreTypes.Timestamp;

const BUDGET_DATA_DOC_ID = "main";
/** After a local payments write, ignore snapshot payments for this long so we don't overwrite with stale cache. */
const PAYMENTS_WRITE_GUARD_MS = 2000;

export default function DatabaseProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const { activeBudgetId, hasBudgets, handleRemovedFromBudget } = useBudget();
  const lastPaymentsWriteAtRef = useRef(0);
  /** Guards the one-time lazy migration of a legacy SNOWBALL payments[] row onto this doc's flat fields (keyed by budgetId so it only fires once per budget). */
  const hasMigratedSnowballRef = useRef<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [isLoadingDb, setIsLoadingDb] = useState(true);
  const [snowballTargetPaymentId, setSnowballTargetPaymentId] = useState<
    string | null
  >(null);
  const [snowball, setSnowball] = useState<number>(0);
  const [snowballSplit, setSnowballSplit] = useState<boolean>(false);
  const [snowballPaidDates, setSnowballPaidDates] = useState<Timestamp[]>([]);
  const [payDate, setPayDate] = useState<Timestamp | null | undefined>(
    undefined,
  );
  const [payPeriodInterval, setPayPeriodInterval] =
    useState<Interval>("MONTHLY");
  const [envelopes, setEnvelopes] = useState<Nvelope[]>([]);
  const [payments, setPaymentsState] = useState<Payment[]>([]);
  const setPayments = (next: Payment[] | ((prev: Payment[]) => Payment[])) => {
    lastPaymentsWriteAtRef.current = Date.now();
    setPaymentsState(next);
  };
  const [isNewUser, setIsNewUser] = useState<boolean>(false);
  const [totalSpendingBudget, setTotalSpendingBudget] = useState<number>(0);
  const [backups, setBackups] = useState<Backup | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [documentExists, setDocumentExists] = useState<boolean | null>(null);

  /** Clears budget fields; leave documentExists/payDate to the snapshot (or explicit reset on logout). */
  function clearBudgetDataState() {
    setSnowballTargetPaymentId(null);
    setSnowball(0);
    setSnowballSplit(false);
    setSnowballPaidDates([]);
    setPayPeriodInterval("MONTHLY");
    setEnvelopes([]);
    setPaymentsState([]);
    setIsNewUser(false);
    setTotalSpendingBudget(0);
    setBackups(null);
    setDbError(null);
  }

  function resetBudgetDocResolution() {
    clearBudgetDataState();
    setPayDate(undefined);
    setDocumentExists(null);
  }

  function clearDbError() {
    setDbError(null);
  }

  function retryDb() {
    setDbError(null);
    setRetryKey((k) => k + 1);
  }

  function normalizeTimestamp(ts: any): Timestamp | null {
    if (!ts) return null;
    if (ts?.toDate instanceof Function) return ts; // already a proper Timestamp
    if (ts?.seconds !== undefined)
      return firestore.Timestamp.fromMillis(ts.seconds * 1000);
    return null;
  }

  function normalizePayment(data: any): Payment {
    return {
      ...data,
      dueDate: normalizeTimestamp(data.dueDate),
      paidDates: data.paidDates?.map(normalizeTimestamp) ?? [],
    };
  }
  useEffect(() => {
    if (!user) {
      resetBudgetDocResolution();
      setIsLoadingDb(false);
      return;
    }
    if (!hasBudgets || !activeBudgetId) {
      resetBudgetDocResolution();
      setIsLoadingDb(false);
      return;
    }

    clearBudgetDataState();
    setIsLoadingDb(true);
    const dataRef = firestore().doc(
      `budgets/${activeBudgetId}/data/${BUDGET_DATA_DOC_ID}`,
    );

    const unsubscribe = dataRef.onSnapshot(
      (docSnapshot) => {
        const data = docSnapshot.data();
        if (data) {
          setDbError(null);
          setDocumentExists(true);
          setIsLoadingDb(false);
          setSnowballTargetPaymentId(data.snowballTargetPaymentId ?? null);
          setEnvelopes(data.envelopes ?? []);
          setPayDate(normalizeTimestamp(data.payDate) ?? null);
          setPayPeriodInterval(data.payPeriodInterval ?? "MONTHLY");

          let snapshotPayments = (data.payments ?? []).map(normalizePayment);
          let resolvedSnowball = roundDollars(data.snowball ?? 0);
          let resolvedSnowballSplit: boolean = data.snowballSplit ?? false;
          let resolvedSnowballPaidDates = ((data.snowballPaidDates ?? []) as unknown[])
            .map(normalizeTimestamp)
            .filter((t): t is Timestamp => t !== null);

          // One-time lazy migration: older budgets stored the snowball as a synthetic
          // payment row (id "SNOWBALL") instead of these flat fields on this doc.
          if (data.snowballSplit === undefined) {
            const legacyIndex = snapshotPayments.findIndex(isSnowballPayment);
            if (legacyIndex !== -1) {
              const legacy = snapshotPayments[legacyIndex];
              resolvedSnowball = roundDollars(legacy.amount ?? 0);
              resolvedSnowballSplit = legacy.interval === SPLIT;
              resolvedSnowballPaidDates = legacy.paidDates ?? [];
              snapshotPayments = snapshotPayments.filter((_: Payment, i: number) => i !== legacyIndex);
            }
            if (hasMigratedSnowballRef.current !== activeBudgetId) {
              hasMigratedSnowballRef.current = activeBudgetId;
              void dataRef.update({
                snowball: resolvedSnowball,
                snowballSplit: resolvedSnowballSplit,
                snowballPaidDates: resolvedSnowballPaidDates,
                payments: cleanPaymentsForFirebase(snapshotPayments),
              });
            }
          }

          setSnowball(resolvedSnowball);
          setSnowballSplit(resolvedSnowballSplit);
          setSnowballPaidDates(resolvedSnowballPaidDates);

          if (
            Date.now() - lastPaymentsWriteAtRef.current >=
            PAYMENTS_WRITE_GUARD_MS
          ) {
            setPaymentsState(snapshotPayments);
          }

          setIsNewUser(data.isNewUser ?? false);
          // Sanitize legacy/drifted values from older writes so every consumer of
          // totalSpendingBudget gets a clean cent-accurate number (no stray -0.00).
          setTotalSpendingBudget(roundDollars(data.totalSpendingBudget ?? 0));
          setBackups(data.backups ?? null);
        } else {
          setDocumentExists(false);
          setPayDate(undefined);
          setIsLoadingDb(false);
        }
      },
      (error) => {
        const isPermissionDenied = isFirestorePermissionDenied(error);
        if (isPermissionDenied && handleRemovedFromBudget && auth().currentUser) {
          setDbError(null);
          setIsNewUser(false);
          setDocumentExists(true);
          handleRemovedFromBudget();
        } else if (isPermissionDenied) {
          setDbError(null);
          resetBudgetDocResolution();
        } else {
          reportError(error, { area: "database", action: "budgetDataListener" });
          setDbError(`Database error: ${error.message}. Please try again.`);
        }
        setIsLoadingDb(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [user, activeBudgetId, hasBudgets, retryKey]);

  const value = {
    isLoadingDb,
    setIsLoadingDb,
    snowballTargetPaymentId,
    setSnowballTargetPaymentId,
    snowball,
    setSnowball,
    snowballSplit,
    setSnowballSplit,
    snowballPaidDates,
    setSnowballPaidDates,
    payDate,
    setPayDate,
    payPeriodInterval,
    setPayPeriodInterval,
    envelopes,
    setEnvelopes,
    payments,
    setPayments,
    isNewUser,
    setIsNewUser,
    totalSpendingBudget,
    setTotalSpendingBudget,
    backups,
    setBackups,
    dbError,
    clearDbError,
    retryDb,
    documentExists,
    setDocumentExists,
  };

  return (
    <DatabaseContext.Provider value={value}>
      {children}
    </DatabaseContext.Provider>
  );
}
