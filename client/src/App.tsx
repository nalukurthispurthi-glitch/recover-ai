import { useEffect, useState } from "react";
import axios from "axios";

interface DashboardStats {
  totalPayments: number;
  successfulPayments: number;
  failedPayments: number;
  revenueRecovered: number;
  revenueAtRisk: number;
  successfulRecoveries: number;
  totalCapturedRevenue: number;
}

interface Payment {
  _id: string;
  paymentId: string;
  customerId: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  failureReason?: string;
  retryCount: number;
  recoveryProbability?: number;
}

interface Prediction {
  recoveryProbability: number;
  recommendation: "retry" | "review" | "stop";
  action: string;
}

interface AuditLog {
  _id: string;
  paymentId: string;
  eventType: string;
  actor: string;
  recoveryProbability?: number;
  recommendation?: "retry" | "review" | "stop";
  action?: string;
  result?: "success" | "failed" | "skipped";
  reason?: string;
  createdAt: string;
}

function App() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [expandedPayment, setExpandedPayment] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const [statsResponse, paymentsResponse] = await Promise.all([
        axios.get("http://localhost:5000/api/dashboard/stats"),
        axios.get("http://localhost:5000/api/payments")
      ]);

      setStats(statsResponse.data);
      setPayments(paymentsResponse.data);
    } catch (error) {
      console.error("Failed to load dashboard:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  };

  const getPrediction = async (
    paymentId: string
  ): Promise<Prediction | null> => {
    try {
      const response = await axios.post(
        `http://localhost:5000/api/recovery/predict/${paymentId}`
      );

      return response.data.prediction;
    } catch (error) {
      console.error("Prediction failed:", error);
      return null;
    }
  };

  const loadAuditTrail = async (paymentId: string) => {
    try {
      const response = await axios.get(
        `http://localhost:5000/api/recovery/audit/${paymentId}`
      );

      setAuditLogs(response.data);
    } catch (error) {
      console.error("Failed to load audit trail:", error);
    }
  };

  const executeRecovery = async (paymentId: string) => {
    setRecovering(paymentId);
    setMessage("");

    try {
      const prediction = await getPrediction(paymentId);

      if (!prediction) {
        setMessage("Could not get an AI recovery decision.");
        return;
      }

      if (prediction.recommendation !== "retry") {
        setMessage(
          `Recovery blocked. AI recommends ${prediction.recommendation}.`
        );

        await loadAuditTrail(paymentId);
        return;
      }

      const response = await axios.post(
        `http://localhost:5000/api/recovery-action/execute/${paymentId}`
      );

      if (response.data.recovered) {
        setMessage(
          `Recovery successful — ${formatCurrency(
            response.data.payment.amount
          )} recovered.`
        );
      } else {
        setMessage(
          "Recovery attempt completed, but payment was not recovered."
        );
      }

      await loadDashboard();
      await loadAuditTrail(paymentId);
    } catch (error: any) {
      console.error("Recovery failed:", error);

      setMessage(
        error?.response?.data?.message ||
          "Recovery could not be completed."
      );
    } finally {
      setRecovering(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        Loading RecoverAI...
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        Failed to load dashboard.
      </div>
    );
  }

  const failedPayments = payments.filter(
    (payment) => payment.status === "failed"
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Header */}
      <header className="border-b border-slate-800 px-8 py-5">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">
              RecoverAI
            </h1>

            <p className="text-sm text-slate-400">
              AI-powered revenue recovery
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm text-slate-300">
            <span className="h-2 w-2 rounded-full bg-green-400" />
            Simulation / Test Mode
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-8 py-8">

        {/* Dashboard Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">

          <StatCard
            title="Total Payments"
            value={stats.totalPayments.toString()}
          />

          <StatCard
            title="Failed Payments"
            value={stats.failedPayments.toString()}
          />

          <StatCard
            title="Revenue at Risk"
            value={formatCurrency(stats.revenueAtRisk)}
          />

          <div className="bg-slate-900 border border-green-900 rounded-xl p-6">
            <p className="text-slate-400 text-sm">
              Revenue Recovered
            </p>

            <p className="text-3xl font-bold mt-2 text-green-400">
              {formatCurrency(stats.revenueRecovered)}
            </p>

            <p className="text-xs text-green-500 mt-2">
              {stats.successfulRecoveries} successful recoveries
            </p>
          </div>
        </div>

        {/* Additional Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <p className="text-slate-400 text-sm">
              Successful Payments
            </p>

            <p className="text-3xl font-bold mt-2">
              {stats.successfulPayments}
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <p className="text-slate-400 text-sm">
              Recovery Success Rate
            </p>

            <p className="text-3xl font-bold mt-2">
              {stats.failedPayments > 0
                ? Math.round(
                    (stats.successfulRecoveries /
                      (stats.successfulRecoveries +
                        stats.failedPayments)) *
                      100
                  )
                : 0}
              %
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <p className="text-slate-400 text-sm">
              Total Captured Revenue
            </p>

            <p className="text-3xl font-bold mt-2">
              {formatCurrency(stats.totalCapturedRevenue)}
            </p>
          </div>
        </div>

        {/* Recovery Message */}
        {message && (
          <div className="mt-6 bg-slate-900 border border-slate-700 rounded-xl px-5 py-4 text-sm">
            {message}
          </div>
        )}

        {/* Recovery Queue */}
        <section className="mt-8">

          <div className="mb-4">
            <h2 className="text-xl font-semibold">
              Recovery Queue
            </h2>

            <p className="text-sm text-slate-400 mt-1">
              AI reviews failed payments and recommends the safest next action.
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">

            <div className="overflow-x-auto">
              <table className="w-full text-sm">

                <thead className="border-b border-slate-800">
                  <tr className="text-left text-slate-400">
                    <th className="px-6 py-4">Payment</th>
                    <th className="px-6 py-4">Amount</th>
                    <th className="px-6 py-4">Method</th>
                    <th className="px-6 py-4">Failure</th>
                    <th className="px-6 py-4">AI Score</th>
                    <th className="px-6 py-4">Action</th>
                  </tr>
                </thead>

                <tbody>

                  {failedPayments.map((payment) => {

                    const probability =
                      payment.recoveryProbability ?? 0;

                    const recommendation =
                      probability >= 0.75
                        ? "retry"
                        : probability >= 0.45
                        ? "review"
                        : "stop";

                    const isExpanded =
                      expandedPayment === payment.paymentId;

                    return (
                      <>
                        {/* Payment Row */}
                        <tr
                          key={payment._id}
                          className="border-b border-slate-800"
                        >

                          <td className="px-6 py-4 font-mono text-xs">
                            {payment.paymentId}
                          </td>

                          <td className="px-6 py-4 font-medium">
                            {formatCurrency(payment.amount)}
                          </td>

                          <td className="px-6 py-4 capitalize">
                            {payment.method}
                          </td>

                          <td className="px-6 py-4 text-slate-400">
                            {payment.failureReason || "—"}
                          </td>

                          {/* AI Score */}
                          <td className="px-6 py-4">

                            <button
                              onClick={() =>
                                setExpandedPayment(
                                  isExpanded
                                    ? null
                                    : payment.paymentId
                                )
                              }
                              className="text-left hover:opacity-80"
                            >

                              <span className="font-semibold">
                                {Math.round(probability * 100)}%
                              </span>

                              <span className="block text-xs text-slate-500 mt-1">
                                {isExpanded
                                  ? "Hide details"
                                  : "How AI decided"}
                              </span>

                            </button>

                          </td>

                          {/* Action */}
                          <td className="px-6 py-4">

                            {recommendation === "retry" && (
                              <button
                                onClick={() =>
                                  executeRecovery(payment.paymentId)
                                }
                                disabled={
                                  recovering === payment.paymentId
                                }
                                className="px-4 py-2 rounded-lg bg-white text-slate-950 font-medium hover:bg-slate-200 disabled:opacity-50"
                              >
                                {recovering === payment.paymentId
                                  ? "Recovering..."
                                  : "Recover"}
                              </button>
                            )}

                            {recommendation === "review" && (
                              <span className="text-yellow-400 font-medium">
                                Review
                              </span>
                            )}

                            {recommendation === "stop" && (
                              <span className="text-red-400 font-medium">
                                Blocked
                              </span>
                            )}

                          </td>

                        </tr>

                        {/* AI Explanation */}
                        {isExpanded && (
                          <tr className="border-b border-slate-800 bg-slate-950">

                            <td
                              colSpan={6}
                              className="px-6 py-5"
                            >

                              <div className="max-w-4xl">

                                <div className="flex items-center justify-between mb-4">

                                  <div>
                                    <p className="text-sm font-semibold text-white">
                                      How AI decided
                                    </p>

                                    <p className="text-xs text-slate-500 mt-1">
                                      RecoverAI uses the payment details and
                                      previous retry information to estimate
                                      recovery likelihood.
                                    </p>
                                  </div>

                                  <span className="text-xs px-3 py-1 rounded-full bg-slate-800 text-slate-300">
                                    AI recommendation:{" "}
                                    <span className="capitalize font-semibold">
                                      {recommendation}
                                    </span>
                                  </span>

                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">

                                  {/* Probability */}
                                  <div className="bg-slate-900 rounded-lg p-4">
                                    <p className="text-xs text-slate-500">
                                      Recovery probability
                                    </p>

                                    <p className="text-xl font-semibold mt-1">
                                      {Math.round(probability * 100)}%
                                    </p>
                                  </div>

                                  {/* Failure */}
                                  <div className="bg-slate-900 rounded-lg p-4">
                                    <p className="text-xs text-slate-500">
                                      Failure reason
                                    </p>

                                    <p className="text-sm font-medium mt-1">
                                      {payment.failureReason ||
                                        "Unknown"}
                                    </p>
                                  </div>

                                  {/* Retry Count */}
                                  <div className="bg-slate-900 rounded-lg p-4">
                                    <p className="text-xs text-slate-500">
                                      Retry count
                                    </p>

                                    <p className="text-xl font-semibold mt-1">
                                      {payment.retryCount} / 3
                                    </p>
                                  </div>

                                  {/* Recommendation */}
                                  <div className="bg-slate-900 rounded-lg p-4">
                                    <p className="text-xs text-slate-500">
                                      Recommended action
                                    </p>

                                    <p className="text-sm font-semibold mt-1 capitalize">
                                      {recommendation}
                                    </p>
                                  </div>

                                </div>

                                {/* Explanation */}
                                <div className="mt-4 bg-slate-900 border border-slate-800 rounded-lg p-4">

                                  <p className="text-xs text-slate-500 mb-1">
                                    Decision explanation
                                  </p>

                                  <p className="text-sm text-slate-300">

                                    {recommendation === "retry" &&
                                      "High recovery probability and the payment is still within the retry limit. RecoverAI recommends a controlled retry."}

                                    {recommendation === "review" &&
                                      "The recovery probability is uncertain, so RecoverAI recommends merchant review instead of automatically retrying."}

                                    {recommendation === "stop" &&
                                      "The recovery probability is low, so RecoverAI avoids another recovery attempt."}

                                  </p>

                                </div>

                              </div>

                            </td>

                          </tr>
                        )}

                      </>
                    );
                  })}

                  {failedPayments.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-10 text-center text-slate-400"
                      >
                        No failed payments currently need attention.
                      </td>
                    </tr>
                  )}

                </tbody>

              </table>
            </div>

          </div>
        </section>

        {/* Audit Trail */}
        <section className="mt-8">

          <div className="mb-4">
            <h2 className="text-xl font-semibold">
              Recovery Audit Trail
            </h2>

            <p className="text-sm text-slate-400 mt-1">
              Transparent record of AI decisions and recovery actions.
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">

            {auditLogs.length === 0 ? (
              <div className="px-6 py-10 text-center text-slate-400">
                Click Recover on a payment to view its audit trail.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">

                {auditLogs.map((log) => (
                  <div
                    key={log._id}
                    className="px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                  >

                    <div>

                      <div className="flex items-center gap-3">

                        <span className="text-xs text-slate-500 font-mono">
                          {formatTime(log.createdAt)}
                        </span>

                        <span className="font-medium capitalize">
                          {log.eventType.replace(/_/g, " ")}
                        </span>

                        <span className="text-xs text-slate-500">
                          by {log.actor}
                        </span>

                      </div>

                      {log.action && (
                        <p className="text-sm text-slate-300 mt-2">
                          {log.action}
                        </p>
                      )}

                      {log.reason && (
                        <p className="text-xs text-slate-500 mt-1">
                          {log.reason}
                        </p>
                      )}

                    </div>

                    <div className="flex items-center gap-4">

                      {log.recoveryProbability !== undefined && (
                        <span className="text-sm text-slate-300">
                          AI:{" "}
                          <strong>
                            {Math.round(
                              log.recoveryProbability * 100
                            )}
                            %
                          </strong>
                        </span>
                      )}

                      {log.result && (
                        <span
                          className={
                            log.result === "success"
                              ? "text-green-400 font-medium"
                              : log.result === "failed"
                              ? "text-red-400 font-medium"
                              : "text-yellow-400 font-medium"
                          }
                        >
                          {log.result}
                        </span>
                      )}

                    </div>

                  </div>
                ))}

              </div>
            )}

          </div>
        </section>

        {/* Recent Payments */}
        <section className="mt-8">

          <div className="mb-4">

            <h2 className="text-xl font-semibold">
              Recent Payments
            </h2>

            <p className="text-sm text-slate-400 mt-1">
              Latest payment activity
            </p>

          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">

            <div className="overflow-x-auto">

              <table className="w-full text-sm">

                <thead className="border-b border-slate-800">

                  <tr className="text-left text-slate-400">

                    <th className="px-6 py-4">
                      Payment
                    </th>

                    <th className="px-6 py-4">
                      Customer
                    </th>

                    <th className="px-6 py-4">
                      Amount
                    </th>

                    <th className="px-6 py-4">
                      Method
                    </th>

                    <th className="px-6 py-4">
                      Status
                    </th>

                    <th className="px-6 py-4">
                      Failure
                    </th>

                  </tr>

                </thead>

                <tbody>

                  {payments.slice(0, 10).map((payment) => (

                    <tr
                      key={payment._id}
                      className="border-b border-slate-800 last:border-0"
                    >

                      <td className="px-6 py-4 font-mono text-xs">
                        {payment.paymentId}
                      </td>

                      <td className="px-6 py-4">
                        {payment.customerId}
                      </td>

                      <td className="px-6 py-4">
                        {formatCurrency(payment.amount)}
                      </td>

                      <td className="px-6 py-4 capitalize">
                        {payment.method}
                      </td>

                      <td className="px-6 py-4">

                        <span
                          className={
                            payment.status === "captured"
                              ? "text-green-400"
                              : "text-red-400"
                          }
                        >
                          {payment.status}
                        </span>

                      </td>

                      <td className="px-6 py-4 text-slate-400">
                        {payment.failureReason || "—"}
                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>

          </div>
        </section>

      </main>
    </div>
  );
}

function StatCard({
  title,
  value
}: {
  title: string;
  value: string;
}) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">

      <p className="text-slate-400 text-sm">
        {title}
      </p>

      <p className="text-3xl font-bold mt-2">
        {value}
      </p>

    </div>
  );
}

export default App;