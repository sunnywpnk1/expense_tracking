"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  ChangeEvent,
  FormEvent,
} from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signInWithCustomToken,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  onSnapshot,
  DocumentData,
  Timestamp,
  getDocs,
  deleteDoc,
  doc,
  writeBatch,
} from "firebase/firestore"; // Added getDocs, deleteDoc, doc, writeBatch
import {
  DollarSign,
  Clock,
  List,
  CreditCard,
  ShoppingBag,
  Utensils,
  Zap,
  Home,
  BarChart2,
  Calendar,
  CheckCircle,
  AlertTriangle,
  ChevronDown,
} from "lucide-react";
// Assuming FullScreenLoader is local, removing the import since I cannot access local files. I'll define a simple one inline if needed, but for now, I'll rely on a basic loading state or assume the component is handled by the platform.
// import FullScreenLoader from "@/components/FullScreenLoader";

// --- FIREBASE CONFIG ---
// NOTE: Using placeholder variables for app_id and firebase_config as per environment mandate
declare const __app_id: string | undefined;
declare const __firebase_config: string | undefined;
declare const __initial_auth_token: string | undefined;

const appId = typeof __app_id !== "undefined" ? __app_id : "default-app-id";
const firebaseConfig =
  typeof __firebase_config !== "undefined" && __firebase_config
    ? JSON.parse(__firebase_config)
    : {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,

        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,

        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,

        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,

        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,

        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      };

// --- INITIALIZE FIREBASE ---
const app = initializeApp(firebaseConfig);
const dbInstance = getFirestore(app);
const authInstance = getAuth(app);

// Helper function to get today's date in YYYY-MM-DD format
const getTodayDate = () => new Date().toISOString().substring(0, 10);

// Simple loading placeholder component
const SimpleLoader = () => (
  <div className="flex justify-center items-center h-screen bg-gray-50">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
    <p className="ml-4 text-lg text-gray-600">Loading...</p>
  </div>
);

interface Expense extends DocumentData {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: Timestamp;
  userId: string;
}

interface NewExpenseState {
  amount: number | "";
  category: string;
  description: string;
  date: string;
}

interface FilterState {
  startDate: string;
  endDate: string;
}

interface CategorySummary {
  category: string;
  total: number;
  percentage: number;
  color: string;
}

interface DashboardCardProps {
  icon: React.ReactNode;
  title: string;
  value: string;
  className: string;
}

// --- CONFIG ---
const CATEGORIES = [
  { name: "Food", icon: Utensils, color: "bg-red-500" },
  { name: "Transportation", icon: Zap, color: "bg-blue-500" },
  { name: "Housing", icon: Home, color: "bg-green-500" },
  { name: "Shopping", icon: ShoppingBag, color: "bg-purple-500" },
  { name: "Other", icon: List, color: "bg-gray-500" },
];

const getCategoryColor = (name: string) =>
  CATEGORIES.find((c) => c.name === name)?.color || "bg-gray-500";

// --- COMPONENTS ---
const DashboardCard: React.FC<DashboardCardProps> = ({
  icon,
  title,
  value,
  className,
}) => (
  <div
    className={`p-5 rounded-xl shadow-lg flex items-center space-x-4 ${className} transition duration-300 hover:shadow-xl`}
  >
    <div className="p-3 bg-white/20 rounded-full">{icon}</div>
    <div>
      <p className="text-sm font-medium opacity-80">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  </div>
);

const ExpenseItem: React.FC<{ expense: Expense }> = ({ expense }) => {
  const dateStr = expense.date.toDate().toLocaleDateString("en-US"); // Changed locale
  const Icon =
    CATEGORIES.find((c) => c.name === expense.category)?.icon || List;
  return (
    <div className="flex justify-between items-center p-3 border-b last:border-b-0 hover:bg-gray-50 transition duration-150">
      <div className="flex items-center space-x-3">
        <div
          className={`p-2 rounded-full ${getCategoryColor(
            expense.category
          ).replace("bg", "text")} bg-opacity-10`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <p className="font-semibold text-gray-800">
            {expense.description || "No Description"}
          </p>
          <p className="text-sm text-gray-500">
            {expense.category} | {dateStr}
          </p>
        </div>
      </div>
      <p className="font-bold text-red-600 text-lg">
        -
        {new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: "THB",
        }).format(
          // Changed locale
          expense.amount
        )}
      </p>
    </div>
  );
};

// --- CATEGORY SUMMARY CHART ---
const CategorySummaryChart: React.FC<{
  summary: CategorySummary[];
  total: number;
}> = ({ summary, total }) => (
  <div className="space-y-3">
    {summary.map((item) => (
      <div key={item.category}>
        <div className="text-gray-700 flex justify-between text-sm mb-1">
          <span>{item.category}</span>
          <span>{item.percentage.toFixed(1)}%</span>
        </div>
        <div className="w-full bg-gray-200 h-3 rounded-full">
          <div
            className={`${item.color} h-3 rounded-full`}
            style={{ width: `${item.percentage}%` }}
          />
        </div>
      </div>
    ))}
  </div>
);

// --- MAIN APP ---
const App = () => {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [newExpense, setNewExpense] = useState<NewExpenseState>({
    amount: "",
    category: CATEGORIES[0].name,
    description: "",
    date: getTodayDate(),
  });
  const [filter, setFilter] = useState<FilterState>({
    startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
  });
  const [message, setMessage] = useState<string>("");
  const [showConfirmModal, setShowConfirmModal] = useState(false); // State for reset confirmation Modal

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(authInstance, (user) => {
      if (user) {
        setUserId(user.uid);
        setLoading(false);
      } else {
        const attemptSignIn = async () => {
          try {
            if (
              typeof __initial_auth_token !== "undefined" &&
              __initial_auth_token
            ) {
              await signInWithCustomToken(authInstance, __initial_auth_token);
            } else {
              await signInAnonymously(authInstance);
            }
          } catch (err) {
            console.error("Sign-in error:", err);
          } finally {
            setLoading(false);
          }
        };
        attemptSignIn();
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    // Use the correct path based on security rules: /artifacts/{appId}/users/{userId}/{collection_name}
    const expensesRef = collection(
      dbInstance,
      `artifacts/${appId}/users/${userId}/expenses`
    );
    const unsubscribe = onSnapshot(
      query(expensesRef),
      (snapshot) => {
        const list: Expense[] = snapshot.docs.map(
          (doc) =>
            ({
              id: doc.id,
              ...doc.data(),
              // Check and convert date to Timestamp (if not already)
              date:
                doc.data().date instanceof Timestamp
                  ? doc.data().date
                  : Timestamp.fromDate(new Date()),
            } as Expense)
        );
        // Sort from newest to oldest
        list.sort(
          (a, b) => b.date.toDate().getTime() - a.date.toDate().getTime()
        );
        setExpenses(list);
      },
      (error) => {
        console.error("Error fetching expenses:", error);
      }
    );
    return () => unsubscribe();
  }, [userId]);

  const handleInputChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setNewExpense((prev) => ({
      ...prev,
      // Convert amount to float or store as ""
      [name]:
        name === "amount" ? (value === "" ? "" : parseFloat(value)) : value,
    }));
  };

  const handleFilterChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFilter((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId || newExpense.amount === "" || newExpense.amount <= 0) {
      setMessage("Please enter a valid amount.");
      setTimeout(() => setMessage(""), 3000);
      return;
    }

    try {
      // Convert date string (YYYY-MM-DD) to Date object and then to Timestamp
      const expenseDate = new Date(newExpense.date);

      const ref = collection(
        dbInstance,
        `artifacts/${appId}/users/${userId}/expenses`
      );
      await addDoc(ref, {
        amount: newExpense.amount,
        category: newExpense.category,
        description: newExpense.description,
        date: Timestamp.fromDate(expenseDate), // Save as Timestamp
        userId,
      });

      // Show confirmation message
      setMessage(
        `Expense ${newExpense.category}: ${newExpense.amount} THB recorded successfully`
      );
      setTimeout(() => setMessage(""), 3000);

      // Clear form, reset date to current
      setNewExpense({
        amount: "",
        category: CATEGORIES[0].name,
        description: "",
        date: getTodayDate(),
      });
    } catch (error) {
      console.error("Error adding document: ", error);
      setMessage("Error recording data.");
      setTimeout(() => setMessage(""), 3000);
    }
  };

  // --- LOGIC for deleting all data ---
  const handleResetData = async () => {
    if (!userId) return;

    try {
      const expensesRef = collection(
        dbInstance,
        `artifacts/${appId}/users/${userId}/expenses`
      );
      // Fetch all documents
      const snapshot = await getDocs(query(expensesRef));

      if (snapshot.empty) {
        setMessage("No expense data to delete.");
        setTimeout(() => setMessage(""), 3000);
        setShowConfirmModal(false);
        return;
      }

      // Use Batch Write to delete multiple documents simultaneously
      const batch = writeBatch(dbInstance);
      snapshot.docs.forEach((d) => {
        batch.delete(
          doc(dbInstance, `artifacts/${appId}/users/${userId}/expenses`, d.id)
        );
      });

      await batch.commit();

      // Notify success
      setMessage("Database reset (All expenses deleted) successfully.");
      setTimeout(() => setMessage(""), 5000);
      setShowConfirmModal(false);
    } catch (error) {
      console.error("Error resetting data: ", error);
      setMessage("Error resetting database.");
      setTimeout(() => setMessage(""), 5000);
      setShowConfirmModal(false);
    }
  };

  const filtered = useMemo(() => {
    const start = new Date(filter.startDate);
    const end = new Date(filter.endDate);
    end.setDate(end.getDate() + 1); // Include the last day

    return expenses.filter((e) => {
      const d = e.date.toDate();
      // Check if the expense date is between Start (>=) and End (<)
      return d.getTime() >= start.getTime() && d.getTime() < end.getTime();
    });
  }, [expenses, filter]);

  const total = filtered.reduce((sum, e) => sum + e.amount, 0);
  const formatCurrency = (a: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "THB",
      minimumFractionDigits: 2,
    }).format(a); // Changed locale

  const categorySummary: CategorySummary[] = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const totalInCat = filtered
        .filter((e) => e.category === cat.name)
        .reduce((sum, e) => sum + e.amount, 0);
      return {
        category: cat.name,
        total: totalInCat,
        percentage: total > 0 ? (totalInCat / total) * 100 : 0,
        color: cat.color,
      };
    }).sort((a, b) => b.total - a.total); // Sort from highest to lowest
  }, [filtered, total]);

  if (loading) return <SimpleLoader />;

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8 font-sans">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="mb-8 p-4 bg-white shadow-lg rounded-xl flex flex-col sm:flex-row justify-between items-center border-b-4 border-blue-500">
          <h1 className="text-3xl font-extrabold text-blue-700 flex items-center mb-2 sm:mb-0">
            <CreditCard className="w-8 h-8 mr-2" />
            Expense Tracking
          </h1>
          <div className="text-sm text-gray-500">
            User ID:{" "}
            <span className="font-mono text-xs p-1 bg-gray-100 rounded-md">
              {userId || "Anonymous"}
            </span>
          </div>
        </header>

        {message && (
          <div
            className="mb-6 flex items-center bg-teal-100 border-l-4 border-teal-500 text-teal-900 p-4 rounded-lg shadow-md transition duration-300"
            role="alert"
          >
            <CheckCircle className="w-5 h-5 mr-2 text-teal-600" />
            <p className="font-semibold">{message}</p>
          </div>
        )}

        <main className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Summary and Filter & Danger Zone */}
          <div className="lg:col-span-1 space-y-8">
            <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <Clock className="w-5 h-5 mr-2 text-blue-500" /> Duration
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-sm font-medium text-gray-600">
                    Start Date
                  </span>
                  <input
                    type="date"
                    name="startDate"
                    value={filter.startDate}
                    onChange={handleFilterChange}
                    className="text-gray-400 mt-1 block w-full rounded-lg border-gray-300 shadow-sm p-2 transition duration-150"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-600">
                    End Date
                  </span>
                  <input
                    type="date"
                    name="endDate"
                    value={filter.endDate}
                    onChange={handleFilterChange}
                    className="text-gray-400 mt-1 block w-full rounded-lg border-gray-300 shadow-sm p-2 transition duration-150"
                  />
                </label>
              </div>
            </div>

            <DashboardCard
              icon={<BarChart2 className="w-6 h-6 text-white" />}
              title="Total Expenses"
              value={formatCurrency(total)}
              className="bg-blue-600 text-white"
            />

            <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
              <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center">
                <BarChart2 className="w-5 h-5 mr-2 text-pink-500" />
                Categories
              </h2>
              <CategorySummaryChart summary={categorySummary} total={total} />
            </div>

            {/* Danger Zone for Reset Button */}
            <div className="bg-red-50 p-6 rounded-xl shadow-lg border-2 border-red-200">
              <h3 className="text-xl font-bold text-red-700 mb-4 flex items-center">
                <AlertTriangle className="w-5 h-5 mr-2" /> Danger Zone
              </h3>
              <p className="text-sm text-red-600 mb-4">
                This action will **permanently delete** all your expense records
                and cannot be undone.
              </p>
              <button
                onClick={() => setShowConfirmModal(true)}
                className="w-full bg-red-600 text-white py-3 rounded-lg font-bold shadow-md hover:bg-red-700 transition duration-150 flex items-center justify-center disabled:bg-red-300"
                disabled={!userId || expenses.length === 0}
              >
                <List className="w-5 h-5 mr-2" /> Delete All Expenses (
                {expenses.length} items)
              </button>
            </div>
          </div>

          {/* Middle Column: Form */}
          <div className="lg:col-span-1">
            <form
              onSubmit={handleSubmit}
              className="bg-white p-6 rounded-xl shadow-2xl border border-gray-100 lg:sticky lg:top-4"
            >
              <h2 className="text-2xl font-bold text-blue-700 mb-6 border-b pb-3">
                Record New Expense
              </h2>

              <div className="space-y-6">
                {/* 1. Amount */}
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 flex items-center mb-1">
                    <DollarSign className="w-4 h-4 mr-1 text-green-600" />{" "}
                    Amount (THB)
                  </span>
                  <input
                    type="number"
                    name="amount"
                    value={newExpense.amount}
                    onChange={handleInputChange}
                    placeholder="250.00"
                    min="0.01"
                    step="0.01"
                    required
                    className="text-gray-700 mt-1 block w-full rounded-lg border-2 border-gray-200 focus:border-blue-500 focus:ring-blue-500 shadow-sm p-3 text-lg transition duration-150"
                  />
                </label>

                {/* 2. Category */}
                <label className="block relative">
                  <span className="text-sm font-medium text-gray-700 flex items-center mb-1">
                    <List className="w-4 h-4 mr-1 text-purple-600" /> Category
                  </span>
                  <select
                    name="category"
                    value={newExpense.category}
                    onChange={handleInputChange}
                    required
                    className="text-gray-400 mt-1 block w-full rounded-lg border-2 border-gray-200 focus:border-purple-500 focus:ring-purple-500 shadow-sm p-3 text-lg bg-white appearance-none transition duration-150"
                  >
                    {CATEGORIES.map((cat) => (
                      <option
                        key={cat.name}
                        value={cat.name}
                        className={"text-gray-800"}
                      >
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none mt-6">
                    <ChevronDown className="w-5 h-5 text-gray-400" />
                  </div>
                </label>

                {/* 3. Date */}
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 flex items-center mb-1">
                    <Calendar className="w-4 h-4 mr-1 text-red-600" /> Date
                  </span>
                  <input
                    type="date"
                    name="date"
                    value={newExpense.date}
                    onChange={handleInputChange}
                    required
                    className="text-gray-400 mt-1 block w-full rounded-lg border-2 border-gray-200 focus:border-blue-500 focus:ring-blue-500 shadow-sm p-3 text-lg bg-white transition duration-150"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Defaults to today's date.
                  </p>
                </label>

                {/* 4. Description */}
                <label className="block">
                  <span className="text-sm font-medium text-gray-700 flex items-center mb-1">
                    <Clock className="w-4 h-4 mr-1 text-orange-600" />{" "}
                    Description (Optional)
                  </span>
                  <input
                    type="text"
                    name="description"
                    value={newExpense.description}
                    onChange={handleInputChange}
                    placeholder="e.g. Coffee, Subway fare"
                    className="text-gray-700 mt-1 block w-full rounded-lg border-2 border-gray-200 focus:border-blue-500 focus:ring-blue-500 shadow-sm p-3 transition duration-150"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="mt-8 w-full bg-green-500 text-white py-3 rounded-xl font-bold text-lg shadow-lg hover:bg-green-600 transition duration-150 disabled:bg-gray-400 disabled:shadow-none"
                disabled={
                  newExpense.amount === "" || newExpense.amount <= 0 || !userId
                }
              >
                <CheckCircle className="w-5 h-5 mr-2 inline-block" />
                Save Expense
              </button>
            </form>
          </div>

          {/* Right Column: Expense List */}
          <div className="lg:col-span-1">
            <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
              <h2 className="text-2xl font-bold text-gray-800 mb-4 border-b pb-2 flex items-center">
                <List className="w-6 h-6 mr-2 text-gray-600" /> Expense List (
                {filtered.length} items)
              </h2>
              <div className="max-h-[600px] overflow-y-auto">
                {filtered.length > 0 ? (
                  filtered.map((expense) => (
                    <ExpenseItem key={expense.id} expense={expense} />
                  ))
                ) : (
                  <div className="text-center text-gray-500 p-6">
                    No expense records found for the selected period.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Confirmation Modal (Replaces window.confirm) */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white p-6 rounded-xl shadow-2xl max-w-sm w-full transform transition duration-300 scale-100 border-t-8 border-red-500">
            <h3 className="text-2xl font-extrabold text-red-600 mb-4 flex items-center">
              <AlertTriangle className="w-7 h-7 mr-2" /> Confirm Permanent
              Deletion
            </h3>
            <p className="text-gray-700 mb-6 leading-relaxed">
              You are about to permanently delete a total of
              <span className="font-bold text-red-600">
                {" "}
                {expenses.length} items{" "}
              </span>
              from your tracker.
              <span className="font-semibold text-red-700"> Are you sure?</span>
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 font-semibold rounded-lg hover:bg-gray-300 transition duration-150"
              >
                Cancel
              </button>
              <button
                onClick={handleResetData}
                className="px-4 py-2 bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 shadow-lg transition duration-150"
              >
                Confirm All Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
