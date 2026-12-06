import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Eye, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatNumber } from '../lib/format';
import type { OrderRecord } from '../types/salesnova';

interface OrdersTransactionsPageProps {
  businessId: number;
  currency: string;
  regions: string[];
  datasetVersion: number;
}

export const OrdersTransactionsPage: React.FC<OrdersTransactionsPageProps> = ({
  businessId,
  currency,
  regions,
  datasetVersion,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('all');
  const [status, setStatus] = useState('all');
  const [sortBy, setSortBy] = useState('orderDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        sortBy,
        sortDir,
      });
      if (search.trim()) params.set('search', search.trim());
      if (region !== 'all') params.set('region', region);
      if (status !== 'all') params.set('status', status);

      const res = await apiFetch<{ orders: OrderRecord[]; total: number }>(
        `/api/businesses/${businessId}/orders?${params.toString()}`
      );
      setOrders(res.orders);
      setTotal(res.total);
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
    }
  }, [businessId, page, pageSize, search, region, status, sortBy, sortDir, datasetVersion]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order ID, customer, product, or city..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setPage(1);
            }}
            aria-label="Filter orders by region"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All Regions</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Filter orders by status"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Processing">Processing</option>
          </select>

          <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
            {formatNumber(total)} orders
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('orderCode')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Order ID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('orderDate')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Date <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Region · City</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-3 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalQuantity')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Qty <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalSales')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Sales <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalProfit')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Profit <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-slate-400">
                    Loading order transactions...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-slate-500">
                    No matching orders found.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-[#0B1530]">
                      {o.orderCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{o.orderDate}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0B1530]">{o.customerName}</p>
                      <p className="text-[11px] text-slate-400">{o.paymentMethod}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {o.regionName} · {o.city}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-[180px] truncate">{o.categories}</td>
                    <td className="px-3 py-3 font-mono tabular-nums text-right">{o.totalQuantity}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                      {formatCurrency(o.totalSales, currency)}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono tabular-nums text-right font-semibold ${
                        o.totalProfit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {formatCurrency(o.totalProfit, currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(o)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[#244A7C] hover:bg-[#F4F7FC] font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page <strong className="font-mono text-[#0B1530]">{page}</strong> of{' '}
            <strong className="font-mono text-[#0B1530]">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-[#0B1530]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1530]">
                  Order {selectedOrder.orderCode}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedOrder.orderDate} · {selectedOrder.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-slate-400 hover:text-[#0B1530]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-slate-400">Customer</p>
                <p className="font-semibold text-[#0B1530] mt-0.5">{selectedOrder.customerName}</p>
                <p className="font-mono text-[11px] text-slate-400">{selectedOrder.customerCode}</p>
              </div>
              <div>
                <p className="text-slate-400">Location</p>
                <p className="font-semibold text-[#0B1530] mt-0.5">
                  {selectedOrder.city}, {selectedOrder.state}
                </p>
                <p className="text-[11px] text-slate-400">{selectedOrder.regionName}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400">Products</p>
                <p className="font-medium text-[#0B1530] mt-0.5">{selectedOrder.products}</p>
              </div>
              <div>
                <p className="text-slate-400">Order Sales</p>
                <p className="font-mono text-base font-bold text-[#0B1530] mt-0.5">
                  {formatCurrency(selectedOrder.totalSales, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Order Profit</p>
                <p
                  className={`font-mono text-base font-bold mt-0.5 ${
                    selectedOrder.totalProfit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                  }`}
                >
                  {formatCurrency(selectedOrder.totalProfit, currency)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Quantity</p>
                <p className="font-mono font-semibold text-[#0B1530] mt-0.5">
                  {selectedOrder.totalQuantity} unit(s)
                </p>
              </div>
              <div>
                <p className="text-slate-400">Average Discount</p>
                <p className="font-mono font-semibold text-[#0B1530] mt-0.5">
                  {(selectedOrder.totalDiscount * 100).toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
