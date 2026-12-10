import React, { useCallback, useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Calendar,
  Check,
  Clock,
  History,
  LogOut,
  MessageSquare,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import iconImg from '../assets/icon.png';
import { MENU_ITEMS, PRICES } from './data/items';
import { submitOrder, setApiUser, getHistory, logoutUser, submitFeedback, getUserFeedback } from './services/api';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import AdminDashboard from './components/AdminDashboard';

const priceValue = (price) => parseInt(String(price).replace(/\D/g, ''), 10) || 0;
const money = (value) => `Rs. ${value}`;
const categories = [...new Set(MENU_ITEMS.map((item) => item.category || 'Other'))];
const categoryStyles = {
  'Main Course': { id: 'main-course', tone: 'main', color: '#dc2626' },
  'Fast Food': { id: 'fast-food', tone: 'fast', color: '#ea580c' },
  Beverages: { id: 'beverages', tone: 'bev', color: '#059669' },
  Dessert: { id: 'dessert', tone: 'dessert', color: '#db2777' },
  Snacks: { id: 'snacks', tone: 'snacks', color: '#4f46e5' },
};

const App = () => {
  const [user, setUser] = useState(null);
  const [userType, setUserType] = useState(null);

  useEffect(() => {
    if (user) setApiUser(user);
  }, [user]);

  const handleLogin = (username, type) => {
    setUser(username);
    setUserType(type);
    setApiUser(username);
  };

  const handleLogout = async () => {
    if (user) await logoutUser();
    localStorage.removeItem('bitespeed_user');
    localStorage.removeItem('bitespeed_type');
    setUser(null);
    setUserType(null);
    setApiUser('Unknown_User');
  };

  if (!user) return <Auth onLogin={handleLogin} />;
  if (userType === 'a') return <AdminDashboard onLogout={handleLogout} />;
  if (userType === 'm') return <Dashboard onLogout={handleLogout} />;
  return <BookingInterface onLogout={handleLogout} username={user} />;
};

const AppHeader = ({ title = 'BiteSpeed', subtitle, actions }) => (
  <header className="cn-topbar">
    <div className="cn-topbar-inner">
      <div className="brand-lockup">
        <div className="flex items-center justify-center bg-white rounded-full p-1.5 shadow-sm w-12 h-12">
          <img src={iconImg} alt="Logo" className="w-full h-full object-contain" />
        </div>
        <div className="min-w-0">
          <h1 className="brand-title truncate">{title}</h1>
          {subtitle && <p className="brand-subtitle truncate">{subtitle}</p>}
        </div>
      </div>
      <div className="topbar-actions">{actions}</div>
    </div>
  </header>
);

const Toast = ({ toast }) => (
  <div className={`cn-toast ${toast.show ? 'show' : ''}`}>{toast.message}</div>
);

const BookingInterface = ({ onLogout, username }) => {
  const [quantities, setQuantities] = useState({});
  const [orderType, setOrderType] = useState('dine-in');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [instructions, setInstructions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyData, setHistoryData] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '' });
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeMobileView, setActiveMobileView] = useState('menu');
  const [refreshing, setRefreshing] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startX, setStartX] = useState(0);
  const [offerApplied, setOfferApplied] = useState(false);
  const [showTrayPopup, setShowTrayPopup] = useState(false);
  const [userSystemFeedbacks, setUserSystemFeedbacks] = useState([]);
  const [systemRating, setSystemRating] = useState(5);
  const [systemComment, setSystemComment] = useState('');
  const [submittingSystemFb, setSubmittingSystemFb] = useState(false);
  const [orderRatingDrafts, setOrderRatingDrafts] = useState({});
  const [editingOrderKey, setEditingOrderKey] = useState(null);
  const [savingOrderKey, setSavingOrderKey] = useState(null);

  const hourOfDay = new Date().getHours();
  const isLive = hourOfDay >= 8 && hourOfDay < 18;

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const tomorrowStr = useMemo(() => {
    const next = new Date();
    next.setDate(next.getDate() + 1);
    return next.toISOString().split('T')[0];
  }, []);

  const selectedItems = useMemo(
    () => Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ item: MENU_ITEMS.find((entry) => entry.id === id), qty }))
      .filter(({ item }) => Boolean(item)),
    [quantities],
  );

  const totalItems = selectedItems.reduce((sum, { qty }) => sum + qty, 0);
  const subtotal = selectedItems.reduce((sum, { item, qty }) => sum + priceValue(item.price) * qty, 0);
  const discount = orderType === 'prebook' ? Math.round(subtotal * 0.05) : 0;
  const finalTotal = subtotal - discount;
  const groupedMenu = categories.map((category) => ({
    category,
    items: MENU_ITEMS.filter((item) => item.category === category),
  }));

  const showToast = (message) => {
    setToast({ show: true, message });
    window.setTimeout(() => setToast({ show: false, message: '' }), 2600);
  };

  const fetchHistory = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingHistory(true);
      const data = await getHistory(username);
      setHistoryData(Array.isArray(data) ? data : []);
      if (!silent) setShowHistory(true);
    } catch {
      if (!silent) showToast('Could not load order history.');
    } finally {
      if (!silent) setLoadingHistory(false);
    }
  }, [username]);

  const fetchMyFeedback = useCallback(async () => {
    try {
      const res = await getUserFeedback(username);
      setUserSystemFeedbacks(Array.isArray(res?.systemFeedbacks) ? res.systemFeedbacks : []);
    } catch {
      // ignore silent fetch failure
    }
  }, [username]);

  const clusteredHistory = useMemo(() => {
    const groups = new Map();
    historyData.forEach((order) => {
      const ts = Number(order.timestamp) || 0;
      const key = `${ts}_${order.is_prebooking ? 1 : 0}_${order.prebooking_datetime || 0}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          timestamp: ts,
          is_prebooking: Boolean(order.is_prebooking),
          prebooking_datetime: order.prebooking_datetime || null,
          time_slot: order.time_slot,
          items: [],
          totalQuantity: 0,
          subtotal: 0,
          order_rating: order.order_rating || null,
          order_feedback_comment: order.order_feedback_comment || '',
        });
      }
      const group = groups.get(key);
      const unitPrice = PRICES[String(order.item || '').toLowerCase()] || 0;
      const qty = Number(order.quantity) || 0;
      group.items.push({ ...order, unitPrice, lineTotal: unitPrice * qty });
      group.totalQuantity += qty;
      group.subtotal += unitPrice * qty;
      if (order.order_rating && !group.order_rating) {
        group.order_rating = order.order_rating;
        group.order_feedback_comment = order.order_feedback_comment || '';
      }
    });

    return Array.from(groups.values())
      .map((group) => {
        const discountAmt = group.is_prebooking ? Math.round(group.subtotal * 0.05) : 0;
        const statuses = group.items.map((it) => it.status || 'pending');
        let overallStatus = 'delivered';
        if (statuses.includes('pending')) overallStatus = 'pending';
        else if (statuses.includes('preparing')) overallStatus = 'preparing';
        else if (statuses.includes('ready')) overallStatus = 'ready';
        return {
          ...group,
          discount: discountAmt,
          totalAmount: Math.max(0, group.subtotal - discountAmt),
          overallStatus,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [historyData]);

  const handleSaveOrderFeedback = async (group) => {
    const draft = orderRatingDrafts[group.key] || {
      rating: group.order_rating || 5,
      comment: group.order_feedback_comment || '',
    };
    if (!draft.rating || draft.rating < 1 || draft.rating > 5) {
      showToast('Select a rating from 1 to 5 stars.');
      return;
    }
    setSavingOrderKey(group.key);
    try {
      const itemsSummary = group.items.map((it) => `${it.quantity}x ${it.item}`).join(', ');
      await submitFeedback({
        username,
        feedback_type: 'order',
        order_timestamp: group.timestamp,
        order_items: itemsSummary,
        rating: draft.rating,
        comment: draft.comment || '',
      });
      showToast('Order rating saved.');
      setEditingOrderKey(null);
      await fetchHistory(true);
    } catch (err) {
      showToast(err?.error || 'Could not save order rating.');
    } finally {
      setSavingOrderKey(null);
    }
  };

  const handleSubmitSystemFeedback = async (event) => {
    event.preventDefault();
    if (!systemRating || systemRating < 1 || systemRating > 5) {
      showToast('Please select a star rating.');
      return;
    }
    setSubmittingSystemFb(true);
    try {
      await submitFeedback({
        username,
        feedback_type: 'system',
        rating: systemRating,
        comment: systemComment.trim(),
      });
      setSystemComment('');
      setSystemRating(5);
      showToast('Thank you for your system feedback!');
      await fetchMyFeedback();
    } catch (err) {
      showToast(err?.error || 'Failed to submit feedback.');
    } finally {
      setSubmittingSystemFb(false);
    }
  };

  useEffect(() => {
    if (activeMobileView === 'feedback') {
      fetchMyFeedback();
    }
  }, [activeMobileView, fetchMyFeedback]);

  useEffect(() => {
    if (activeMobileView !== 'orders') return undefined;
    const interval = window.setInterval(() => fetchHistory(true), 5000);
    return () => window.clearInterval(interval);
  }, [fetchHistory, activeMobileView]);

  useEffect(() => {
    if (orderType !== 'prebook' || totalItems === 0 || offerApplied) return;
    setOfferApplied(true);
    confetti({
      particleCount: 90,
      spread: 70,
      origin: { y: 0.64 },
      colors: ['#006c49', '#4edea3', '#f59e0b', '#855300'],
      zIndex: 9999,
    });
  }, [offerApplied, orderType, totalItems]);

  useEffect(() => {
    if (orderType !== 'prebook' || totalItems === 0) setOfferApplied(false);
  }, [orderType, totalItems]);

  const handleQuantity = (id, delta) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(10, (prev[id] || 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleSetQuantity = (id, value) => {
    if (value === '') {
      setQuantities((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      return;
    }
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) return;
    setQuantities((prev) => ({ ...prev, [id]: Math.max(0, Math.min(10, parsed)) }));
  };

  const jumpToCategory = (category) => {
    setActiveCategory(category);
    const target = category === 'All'
      ? document.getElementById('booking-menu')
      : document.getElementById(`cat-${categoryStyles[category]?.id || category.toLowerCase().replace(/\s+/g, '-')}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTouchStart = (event) => {
    if (window.scrollY === 0) setStartY(event.touches[0].clientY);
    setStartX(event.touches[0].clientX);
  };

  const handleTouchMove = (event) => {
    if (window.scrollY !== 0 || startY <= 0 || refreshing) return;
    if (event.touches[0].clientY - startY > 86) {
      setRefreshing(true);
      setQuantities({});
      setInstructions([]);
      window.setTimeout(() => setRefreshing(false), 900);
      setStartY(0);
    }
  };

  const handleTouchEnd = (event) => {
    setStartY(0);
    setStartX(0);
  };

  const addInstruction = () => {
    if (instructions.length >= 5) return;
    setInstructions((prev) => [...prev, { text: '', items: [] }]);
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    if (totalItems === 0) {
      showToast('Add at least one item to continue.');
      return;
    }

    const now = new Date();
    if (orderType === 'prebook') {
      if (!date || !time) {
        showToast('Choose a date and time for prebooking.');
        return;
      }
      const selectedDateTime = new Date(`${date}T${time}`);
      if (selectedDateTime <= now) {
        showToast('Prebook time must be in the future.');
        return;
      }
      const hour = selectedDateTime.getHours();
      if (hour < 8 || hour >= 18) {
        showToast('Canteen operates between 8 AM and 6 PM.');
        return;
      }
    }

    setLoading(true);
    const timestamp = Math.floor(now.getTime() / 1000);
    const prebookDate = orderType === 'prebook' ? new Date(date) : null;
    const ordersArray = selectedItems.map(({ item, qty }) => {
      const itemInstructions = instructions
        .filter((inst) => inst.items.includes(item.id) && inst.text.trim())
        .map((inst) => inst.text.trim())
        .join(' | ');

      return {
        username,
        item: item.id,
        time_slot: orderType === 'prebook' ? Number.parseInt(time.split(':')[0], 10) : now.getHours(),
        quantity: qty,
        is_prebooking: orderType === 'prebook' ? 1 : 0,
        takeaway: 0,
        day_of_week: orderType === 'prebook' ? prebookDate.getDay() : now.getDay(),
        prebooking_date: orderType === 'prebook' ? date : '',
        prebooking_time: orderType === 'prebook' ? time : '',
        notes: itemInstructions,
        status: 'pending',
        timestamp,
      };
    });


    try {
      await submitOrder(ordersArray);
      showToast('Order booked successfully.');
      setQuantities({});
      setInstructions([]);
      setDate('');
      setTime('');
    } catch {
      showToast('Order failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="app-bg"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <Toast toast={toast} />
      {refreshing && (
        <div className="fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full bg-white/90 p-3 shadow-lg">
          <RefreshCw className="animate-spin text-[var(--primary)]" size={20} />
        </div>
      )}

      <AppHeader
        title="BiteSpeed Co."
        subtitle={`Hello, ${username}`}
        actions={(
          <>
            <span className={`cn-chip ${isLive ? 'cn-chip-success' : 'cn-chip-danger'} text-[11px] sm:text-sm max-w-[150px] sm:max-w-none overflow-hidden text-ellipsis whitespace-nowrap`}>
              {isLive ? <span className="pulse-dot" /> : null}
              {isLive ? 'Live' : 'Offline'}
            </span>
            <button className="cn-button cn-button-danger cn-icon-button" onClick={onLogout} type="button" aria-label="Logout">
              <LogOut size={17} />
            </button>
          </>
        )}
      />

      {activeMobileView === 'menu' && (
      <main className="app-shell max-w-md mx-auto">
        <section className="mb-6">
          <aside className="glass-card p-5">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="section-title text-2xl">Ordering Method</h2>
                <p className="section-copy">
                  {orderType === 'prebook' ? 'Reserve ahead and save 5%.' : 'Immediate prep for dine-in.'}
                </p>
              </div>
            </div>
            <div className="cn-segmented">
              <button
                className={`cn-segment cn-segment-dine ${orderType === 'dine-in' ? 'active' : ''}`}
                onClick={() => setOrderType('dine-in')}
                type="button"
              >
                <img src={iconImg} alt="" className="w-4 h-4 object-contain brightness-0 invert" />
                Dine-In
              </button>
              <button
                className={`cn-segment cn-segment-prebook ${orderType === 'prebook' ? 'active' : ''}`}
                onClick={() => {
                  setOrderType('prebook');
                  if (!date) setDate(todayStr);
                  if (!time) setTime('13:00');
                  if (navigator.vibrate) navigator.vibrate(35);
                }}
                type="button"
              >
                <Calendar size={16} />
                Prebook
              </button>
            </div>

            {orderType === 'prebook' && (
              <div className="mt-4 flex flex-col gap-4">
                <div className="flex gap-2">
                  <button className="cn-button cn-button-secondary flex-1" onClick={() => setDate(todayStr)} type="button">Today</button>
                  <button className="cn-button cn-button-secondary flex-1" onClick={() => setDate(tomorrowStr)} type="button">Tomorrow</button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="form-label" htmlFor="order-date">Date</label>
                    <input
                      id="order-date"
                      className="form-input"
                      type="date"
                      min={todayStr}
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" htmlFor="order-time">Time</label>
                    <input
                      id="order-time"
                      className="form-input"
                      type="time"
                      min="08:00"
                      max="18:00"
                      value={time}
                      onChange={(event) => setTime(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </aside>
        </section>

        <section className="mb-6">
          <div>
            <div className="flex justify-between items-end mb-4" id="booking-menu">
              <h3 className="font-display-lg text-2xl text-[var(--on-surface)] m-0">Menu</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded text-[var(--on-surface-variant)]/70 uppercase">
                 {MENU_ITEMS.length} Items Total
              </span>
            </div>
            
            <div className="sticky top-[64px] z-40 bg-white/90 backdrop-blur-md border-b border-[var(--surface-container-high)] flex overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 mb-4">
                {['All', ...categories].map((category) => {
                  const isActive = activeCategory === category;
                  const tone = category === 'All' ? 'main' : (categoryStyles[category]?.tone || 'main');
                  const colorVar = category === 'All' ? 'var(--on-surface)' : (categoryStyles[category]?.color || 'var(--on-surface)');
                  return (
                    <button
                      key={category}
                      className={`font-righteous flex-shrink-0 px-4 py-3 text-[14px] uppercase tracking-wider active:scale-95 transition-all relative group ${isActive ? 'opacity-100' : 'opacity-60 hover:opacity-100'}`}
                      style={{ color: colorVar }}
                      onClick={() => jumpToCategory(category)}
                      type="button"
                    >
                      {category}
                      <div className={`absolute bottom-0 left-4 right-4 h-[3px] rounded-t-full transition-all ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'} ${category === 'All' ? 'bg-[var(--on-surface)]' : `gradient-${tone}`}`}></div>
                    </button>
                  );
                })}
            </div>

            <div className="menu-category-stack">
              {groupedMenu.map(({ category, items }) => (
                <section
                  className="menu-category"
                  id={`cat-${categoryStyles[category]?.id || category.toLowerCase().replace(/\s+/g, '-')}`}
                  key={category}
                >
                  <div className="category-line">
                    <span className={`ultra-pro-header font-black uppercase tracking-[0.15em] text-white px-5 rounded-full text-sm py-2 gradient-${categoryStyles[category]?.tone || 'main'}`}>{category}</span>
                  </div>
                  <div className="menu-list">
                    {items.map((item, index) => (
                      <MenuRow
                        key={item.id}
                        item={item}
                        index={index}
                        quantity={quantities[item.id] || 0}
                        onQuantity={handleQuantity}
                        onSetQuantity={handleSetQuantity}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-8 space-y-5 pb-12">


          {totalItems > 0 && (
            <aside className="glass-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="section-title text-xl">Special Instructions</h2>
                <button className="cn-button cn-button-secondary" onClick={addInstruction} type="button">Add</button>
              </div>
              <div className="space-y-3">
                {instructions.length === 0 && (
                  <p className="m-0 text-sm font-semibold text-[var(--on-surface-variant)]">No special instructions added.</p>
                )}
                {instructions.map((inst, index) => (
                  <InstructionCard
                    key={`${index}-${inst.items.join('-')}`}
                    inst={inst}
                    index={index}
                    quantities={quantities}
                    setInstructions={setInstructions}
                  />
                ))}
              </div>
            </aside>
          )}

          <aside className="glass-card p-5 mt-8 border-t-4 border-[var(--primary)] shadow-xl">
            <h2 className="section-title text-2xl mb-4">Order Summary</h2>
            <div className="space-y-3">
              <SummaryLine label="Items selected" value={totalItems} />
              <SummaryLine label="Subtotal" value={money(subtotal)} />
              {orderType === 'prebook' && totalItems > 0 && (
                <SummaryLine className="cn-chip-success rounded-2xl p-3" label="Prebook discount" value={`- ${money(discount)}`} />
              )}
              <div className="flex items-center justify-between border-t border-dashed border-[var(--outline-variant)] pt-4 text-xl font-bold">
                <span>Total</span>
                <span>{money(finalTotal)}</span>
              </div>
            </div>

            <button className="cn-button cn-button-primary mt-5 w-full text-lg h-14 shadow-lg" disabled={loading || totalItems === 0} onClick={handleSubmit} type="button">
              <Check size={20} />
              {loading ? 'Processing...' : `Confirm Order (${totalItems})`}
            </button>
          </aside>
        </section>
      </main>
      )}

      {activeMobileView === 'orders' && (
        <main className="mx-auto max-w-2xl pt-24 pb-32 px-4 animate-in fade-in duration-500 relative z-10">
          <div className="glass-card p-5 sm:p-6 border-t-4 border-[var(--primary)] shadow-2xl rounded-[32px]">
            <div className="flex items-center justify-between gap-3 mb-6">
              <h2 className="font-['Righteous'] text-2xl sm:text-3xl text-[var(--on-surface)] flex items-center gap-3">
                <History size={26} className="text-[var(--primary)]" />
                Order History
              </h2>
              <button className="cn-button cn-button-secondary" onClick={() => fetchHistory(false)} type="button">
                <RefreshCw size={15} />
                Refresh
              </button>
            </div>
            {loadingHistory ? (
              <div className="text-center py-12 text-[var(--on-surface-variant)] animate-pulse">
                <div className="inline-block w-12 h-12 rounded-full border-4 border-[var(--primary)] border-t-transparent animate-spin mb-4"></div>
                <p>Loading your past orders...</p>
              </div>
            ) : clusteredHistory.length === 0 ? (
              <div className="text-center py-12 text-[var(--on-surface-variant)] bg-[var(--surface-container-low)] rounded-3xl border border-dashed border-[var(--outline-variant)]">
                <Receipt size={48} className="mx-auto mb-4 opacity-50" />
                <p className="text-lg font-bold mb-2">No orders yet</p>
                <p className="opacity-70 text-sm">When you place an order, it will appear here.</p>
              </div>
            ) : (
              <div className="space-y-5">
                {clusteredHistory.map((group) => {
                  const isEditing = editingOrderKey === group.key || !group.order_rating;
                  const draft = orderRatingDrafts[group.key] || {
                    rating: group.order_rating || 5,
                    comment: group.order_feedback_comment || '',
                  };
                  const statusBadgeColor = (st) => (
                    st === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    st === 'preparing' ? 'bg-blue-100 text-blue-800' :
                    st === 'ready' ? 'bg-emerald-100 text-emerald-800' :
                    'bg-gray-100 text-gray-800'
                  );
                  return (
                    <div key={group.key} className="bg-white/85 backdrop-blur-sm p-4 sm:p-5 rounded-[22px] border border-white/70 shadow-[0_4px_20px_rgba(0,0,0,0.06)] relative overflow-hidden">
                      <div className={`absolute top-0 left-0 w-full h-1 ${
                        group.overallStatus === 'pending' ? 'bg-yellow-400' :
                        group.overallStatus === 'preparing' ? 'bg-blue-400' :
                        group.overallStatus === 'ready' ? 'bg-emerald-400' :
                        'bg-gray-400'
                      }`} />

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-1 mb-3">
                        <div>
                          <div className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                            <Clock size={14} className="text-[var(--primary)]" />
                            {group.timestamp ? new Date(group.timestamp * 1000).toLocaleString() : 'Just now'}
                          </div>
                          {group.is_prebooking && (
                            <div className="text-xs font-bold text-orange-600 mt-0.5 flex items-center gap-1">
                              <Calendar size={12} />
                              Prebook Slot: {group.prebooking_datetime ? new Date(group.prebooking_datetime * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : `${group.time_slot}:00`}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${group.is_prebooking ? 'bg-orange-100 text-orange-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {group.is_prebooking ? 'Prebook' : 'Dine-In'}
                          </span>
                          <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                            {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="px-3 py-2 font-bold">Item</th>
                              <th className="px-3 py-2 font-bold text-center">Qty</th>
                              <th className="px-3 py-2 font-bold text-right">Amount</th>
                              <th className="px-3 py-2 font-bold text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.items.map((itemRow, idx) => (
                              <tr key={`${group.key}_${itemRow.item}_${idx}`}>
                                <td className="px-3 py-2.5 font-semibold text-slate-800 capitalize">
                                  <div>{itemRow.item}</div>
                                  {itemRow.notes ? (
                                    <div className="text-[11px] font-normal italic text-slate-500 mt-0.5">Note: {itemRow.notes}</div>
                                  ) : null}
                                </td>
                                <td className="px-3 py-2.5 text-center font-bold text-slate-700">{itemRow.quantity}</td>
                                <td className="px-3 py-2.5 text-right font-semibold text-slate-700">{money(itemRow.lineTotal)}</td>
                                <td className="px-3 py-2.5 text-right">
                                  <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${statusBadgeColor(itemRow.status)}`}>
                                    {itemRow.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-slate-50/80 border-t border-slate-200 text-xs font-bold text-slate-800">
                            <tr>
                              <td className="px-3 py-2">
                                Total ({group.totalQuantity} qty)
                                {group.discount > 0 ? <span className="ml-2 text-[11px] text-emerald-700">(-{money(group.discount)} prebook)</span> : null}
                              </td>
                              <td className="px-3 py-2 text-center">{group.totalQuantity}</td>
                              <td className="px-3 py-2 text-right text-[var(--primary)]">{money(group.totalAmount)}</td>
                              <td className="px-3 py-2" />
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-200/70">
                        {!isEditing && group.order_rating ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-amber-50/70 px-3.5 py-2.5 border border-amber-200/70">
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-bold text-slate-700 mr-1">Your Rating:</span>
                                {[1, 2, 3, 4, 5].map((starVal) => (
                                  <Star key={starVal} size={14} className={starVal <= group.order_rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                                ))}
                                <span className="text-xs font-bold text-amber-800 ml-1">{group.order_rating}/5</span>
                              </div>
                              {group.order_feedback_comment ? (
                                <p className="text-xs text-slate-600 italic">&ldquo;{group.order_feedback_comment}&rdquo;</p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              className="text-xs font-bold text-[var(--primary)] hover:underline"
                              onClick={() => {
                                setOrderRatingDrafts((prev) => ({
                                  ...prev,
                                  [group.key]: {
                                    rating: group.order_rating || 5,
                                    comment: group.order_feedback_comment || '',
                                  },
                                }));
                                setEditingOrderKey(group.key);
                              }}
                            >
                              Edit Rating
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2 rounded-2xl bg-slate-50/90 p-3 border border-slate-200/70">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Rate this order</span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((starVal) => (
                                  <button
                                    key={starVal}
                                    type="button"
                                    aria-label={`Rate ${starVal} stars`}
                                    onClick={() => setOrderRatingDrafts((prev) => ({
                                      ...prev,
                                      [group.key]: { ...draft, rating: starVal },
                                    }))}
                                    className="p-0.5 transition-transform hover:scale-110"
                                  >
                                    <Star size={18} className={starVal <= draft.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                className="form-input text-xs py-2"
                                placeholder="How was the food & prep time? (optional)"
                                value={draft.comment}
                                onChange={(e) => setOrderRatingDrafts((prev) => ({
                                  ...prev,
                                  [group.key]: { ...draft, comment: e.target.value },
                                }))}
                              />
                              <button
                                type="button"
                                disabled={savingOrderKey === group.key}
                                onClick={() => handleSaveOrderFeedback(group)}
                                className="cn-button cn-button-primary text-xs px-3 py-2 shrink-0"
                              >
                                {savingOrderKey === group.key ? 'Saving...' : 'Rate'}
                              </button>
                              {group.order_rating && (
                                <button
                                  type="button"
                                  onClick={() => setEditingOrderKey(null)}
                                  className="cn-button cn-button-secondary text-xs px-2.5 py-2 shrink-0"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      {activeMobileView === 'feedback' && (
        <main className="mx-auto max-w-2xl pt-24 pb-32 px-4 animate-in fade-in duration-500 relative z-10 space-y-6">
          <div className="glass-card p-6 border-t-4 border-[var(--primary)] shadow-2xl rounded-[32px]">
            <h2 className="font-['Righteous'] text-2xl sm:text-3xl mb-2 text-[var(--on-surface)] flex items-center gap-3">
              <MessageSquare size={26} className="text-[var(--primary)]" />
              Rate Entire System
            </h2>
            <p className="text-sm text-[var(--on-surface-variant)] mb-5">
              Share your overall feedback on BiteSpeed (ordering experience, speed, canteen quality). You can also rate individual orders in the History tab.
            </p>

            <form onSubmit={handleSubmitSystemFeedback} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Overall System Rating
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      aria-label={`Rate system ${starVal} stars`}
                      onClick={() => setSystemRating(starVal)}
                      className="p-1 transition-transform hover:scale-110"
                    >
                      <Star size={28} className={starVal <= systemRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-bold text-slate-700">{systemRating} / 5</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Your Review / Suggestions
                </label>
                <textarea
                  rows={3}
                  className="form-input resize-none"
                  placeholder="Tell management and admin what's working great or what can be improved..."
                  value={systemComment}
                  onChange={(e) => setSystemComment(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={submittingSystemFb}
                className="cn-button cn-button-primary w-full h-12 text-base"
              >
                <Check size={18} />
                {submittingSystemFb ? 'Submitting...' : 'Submit System Feedback'}
              </button>
            </form>
          </div>

          <div className="glass-card p-6 rounded-[28px] shadow-xl">
            <h3 className="font-['Righteous'] text-xl text-slate-800 mb-4">Your Past System Reviews</h3>
            {userSystemFeedbacks.length === 0 ? (
              <p className="text-sm text-slate-500">You haven&apos;t submitted a system review yet.</p>
            ) : (
              <div className="space-y-3">
                {userSystemFeedbacks.map((fb) => (
                  <div key={fb.id} className="rounded-2xl bg-white/80 p-4 border border-slate-200/70">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <Star key={starVal} size={15} className={starVal <= fb.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                        ))}
                        <span className="text-xs font-bold text-slate-700 ml-1">{fb.rating}/5</span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400">
                        {fb.created_at ? new Date(fb.created_at * 1000).toLocaleString() : ''}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">
                      {fb.comment ? fb.comment : <span className="italic text-slate-400">No comment</span>}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Floating Tray Icon */}
      <div className="fixed bottom-24 right-4 lg:right-6 z-50 flex flex-col items-end pointer-events-none">
        {showTrayPopup && (
          <div className="mb-4 w-80 max-w-[calc(100vw-32px)] rounded-[24px] bg-[rgba(48,49,46,0.95)] p-5 text-[var(--inverse-on-surface)] shadow-2xl backdrop-blur-xl animate-in slide-in-from-bottom-2 pointer-events-auto">
            <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
              <h3 className="m-0 text-lg font-bold">Your Tray</h3>
              <button className="rounded-full p-1 hover:bg-white/10" onClick={() => setShowTrayPopup(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-3 pr-2">
              {selectedItems.length === 0 ? (
                <p className="text-sm opacity-70">Tray is empty.</p>
              ) : selectedItems.map(({ item, qty }) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate flex-1">{item.name} <span className="opacity-70 text-xs">x{qty}</span></span>
                  <span className="font-semibold">{money(priceValue(item.price) * qty)}</span>
                </div>
              ))}
            </div>
            {totalItems > 0 && (
              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between font-bold">
                <span>Total</span>
                <span className="text-[var(--primary)]">{money(finalTotal)}</span>
              </div>
            )}
          </div>
        )}
        <button 
          className="hidden lg:flex h-16 w-16 items-center justify-center rounded-full bg-[var(--inverse-surface)] text-[var(--inverse-on-surface)] shadow-[0_8px_30px_rgb(0,0,0,0.2)] hover:scale-105 transition-transform relative border border-white/10 pointer-events-auto"
          onClick={() => setShowTrayPopup(!showTrayPopup)}
          title="View Tray"
        >
          <ShoppingBag size={26} />
          {totalItems > 0 && (
            <span className="absolute top-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow-sm ring-2 ring-white">
              {totalItems}
            </span>
          )}
        </button>
      </div>

      {totalItems > 0 && activeMobileView === 'menu' && (
        <button 
          className="fixed bottom-24 right-4 z-40 bg-[var(--inverse-surface)] text-[var(--inverse-on-surface)] w-14 h-14 rounded-full shadow-2xl border border-white/10 flex items-center justify-center active:scale-90 transition-transform lg:hidden"
          onClick={() => setShowTrayPopup(!showTrayPopup)}
        >
          <ShoppingBag size={24} />
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full border-2 border-[var(--background)]">
            {totalItems}
          </span>
        </button>
      )}

      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center bg-white/90 backdrop-blur-xl border border-[var(--outline-variant)] shadow-[0_8px_30px_rgb(0,0,0,0.12)] rounded-full p-1.5 gap-1 w-max max-w-[calc(100vw-24px)]">
        <button 
          className={`font-righteous flex items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-full text-xs sm:text-sm tracking-wide transition-all ${activeMobileView === 'menu' ? 'bg-yellow-400 text-slate-900 shadow-lg' : 'text-[var(--on-surface-variant)] hover:bg-[var(--surface-container-high)]'}`} 
          onClick={() => { setActiveMobileView('menu'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} 
          type="button"
        >
          <img src={iconImg} alt="Order" className={`w-5 h-5 object-contain ${activeMobileView === 'menu' ? 'brightness-0' : 'brightness-0 opacity-50'}`} style={activeMobileView === 'menu' ? {filter: 'invert(9%) sepia(85%) saturate(7181%) hue-rotate(345deg) brightness(85%) contrast(105%)'} : {}} />
          Order
        </button>
        <button 
          className={`font-righteous flex items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-full text-xs sm:text-sm tracking-wide transition-all ${activeMobileView === 'orders' ? 'bg-yellow-400 text-slate-900 shadow-lg' : 'text-[var(--on-surface-variant)] hover:bg-[var(--surface-container-high)]'}`} 
          onClick={() => { setActiveMobileView('orders'); fetchHistory(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} 
          type="button"
        >
          <History size={18} />
          History
        </button>
        <button 
          className={`font-righteous flex items-center justify-center gap-2 px-4 sm:px-6 py-3 rounded-full text-xs sm:text-sm tracking-wide transition-all ${activeMobileView === 'feedback' ? 'bg-yellow-400 text-slate-900 shadow-lg' : 'text-[var(--on-surface-variant)] hover:bg-[var(--surface-container-high)]'}`} 
          onClick={() => { setActiveMobileView('feedback'); fetchMyFeedback(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} 
          type="button"
        >
          <MessageSquare size={18} />
          Feedback
        </button>
      </nav>
    </div>
  );
};

const SummaryLine = ({ label, value, className = '' }) => (
  <div className={`flex items-center justify-between gap-4 text-sm font-semibold text-[var(--on-surface-variant)] ${className}`}>
    <span>{label}</span>
    <strong className="text-[var(--on-surface)]">{value}</strong>
  </div>
);

const MenuRow = ({ item, quantity, onQuantity, onSetQuantity, index }) => (
  <article className="menu-row-card" style={{ animationDelay: `${Math.min(index * 42, 220)}ms` }}>
    <div className="menu-row-image">
      <img src={item.img} alt={item.name} loading="lazy" />
    </div>
    <div className="menu-row-body">
      <div className="min-w-0">
        <h3>{item.name}</h3>
        <p>{item.description}</p>
      </div>
      <div className="menu-row-meta">
        <span>{item.price}</span>
      </div>
    </div>
    <div className="menu-row-qty">
      <button className="qty-round ghost" onClick={() => onQuantity(item.id, -1)} type="button" aria-label={`Decrease ${item.name}`}>
        <Minus size={15} />
      </button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        value={quantity || ''}
        onChange={(event) => onSetQuantity(item.id, event.target.value)}
        placeholder="0"
        aria-label={`${item.name} quantity`}
      />
      <button className="qty-round add" onClick={() => onQuantity(item.id, 1)} type="button" aria-label={`Increase ${item.name}`}>
        <Plus size={15} />
      </button>
    </div>
  </article>
);

const InstructionCard = ({ inst, index, quantities, setInstructions }) => {
  const selectedIds = Object.keys(quantities).filter((id) => quantities[id] > 0);
  return (
    <div className="rounded-3xl border border-white/70 bg-white/55 p-4">
      <div className="mb-3 flex gap-2">
        <input
          className="form-input"
          type="text"
          placeholder="Extra spicy, no onion..."
          value={inst.text}
          onChange={(event) => {
            setInstructions((prev) => prev.map((entry, idx) => (idx === index ? { ...entry, text: event.target.value } : entry)));
          }}
        />
        <button
          className="cn-button cn-button-danger cn-icon-button"
          onClick={() => setInstructions((prev) => prev.filter((_, idx) => idx !== index))}
          type="button"
          aria-label="Remove instruction"
        >
          <X size={16} />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {selectedIds.map((id) => {
          const item = MENU_ITEMS.find((entry) => entry.id === id);
          const active = inst.items.includes(id);
          return (
            <button
              key={id}
              className={`cn-button ${active ? 'cn-button-primary' : 'cn-button-secondary'}`}
              onClick={() => {
                setInstructions((prev) => prev.map((entry, idx) => {
                  if (idx !== index) return entry;
                  return {
                    ...entry,
                    items: active ? entry.items.filter((itemId) => itemId !== id) : [...entry.items, id],
                  };
                }));
              }}
              type="button"
            >
              {item?.name || id}
            </button>
          );
        })}
      </div>
    </div>
  );
};


export default App;
