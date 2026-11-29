import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MenuItem, Room, Booking, BookingStatus } from '../../types';
import { FoodCard } from '../dining/FoodCard';
import AddFoodModal from '../modals/AddFoodModal';
import {
    CheckCircle,
    Search,
    Plus,
    UtensilsCrossed,
    X,
    ChevronDown,
    ChefHat,
    ShoppingBag,
    Minus,
    RefreshCw,
    Receipt,
    AlertCircle,
} from 'lucide-react';
import {
    PersistedFoodOrder,
    getDiningMenu,
    createDiningMenuItem,
    updateDiningMenuItem,
    deleteDiningMenuItem,
    getDiningOrders,
    placeDiningOrder,
    updateDiningOrderStatus,
} from '../../services/diningApi';

interface FoodPageProps {
    rooms: Room[];
    bookings?: Booking[];
    isAdmin?: boolean;
    onOrderDelivered?: () => void;
}

const CATEGORIES = ['All', 'Starters', 'Mains', 'Desserts', 'Drinks'];

const FoodPage: React.FC<FoodPageProps> = ({
    rooms,
    bookings = [],
    isAdmin = false,
    onOrderDelivered,
}) => {
    const [menu, setMenu] = useState<MenuItem[]>([]);
    const [incomingOrders, setIncomingOrders] = useState<PersistedFoodOrder[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeCategory, setActiveCategory] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedRoomNumber, setSelectedRoomNumber] = useState<string>('');
    const [cart, setCart] = useState<{ item: MenuItem; quantity: number }[]>([]);
    const [activeTab, setActiveTab] = useState<'menu' | 'inbox'>('menu');
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

    // Occupied in-house rooms (from active CHECKED_IN bookings)
    const occupiedRooms = useMemo(() => {
        const checkedInBookings = bookings.filter((b) => b.status === BookingStatus.CHECKED_IN);
        const list: { roomNumber: string; guestName: string }[] = [];
        const seen = new Set<string>();
        checkedInBookings.forEach((b) => {
            const room = rooms.find((r) => r.id === b.roomId);
            const roomNum = room?.number || String(b.roomId);
            if (!seen.has(roomNum)) {
                seen.add(roomNum);
                list.push({ roomNumber: roomNum, guestName: b.guestName });
            }
        });
        return list;
    }, [rooms, bookings]);

    const loadDiningData = useCallback(async (silent = false) => {
        if (!silent) setIsLoading(true);
        try {
            const [menuData, ordersData] = await Promise.all([
                getDiningMenu(),
                getDiningOrders(),
            ]);
            setMenu(menuData);
            setIncomingOrders(ordersData);
            setError(null);
        } catch (err: any) {
            if (!silent) setError(err?.message || 'Failed to load dining data.');
        } finally {
            if (!silent) setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDiningData(false);
        const interval = setInterval(() => {
            if (!document.hidden) {
                loadDiningData(true);
            }
        }, 15000);
        return () => clearInterval(interval);
    }, [loadDiningData]);

    const filteredItems = menu.filter((item) => {
        const matchesCategory = activeCategory === 'All' || item.category === activeCategory;
        const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCategory && matchesSearch;
    });

    const addToCart = (item: MenuItem) => {
        setCart((prev) => {
            const existing = prev.find((i) => i.item.id === item.id);
            if (existing) {
                return prev.map((i) => (i.item.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
            }
            return [...prev, { item, quantity: 1 }];
        });
    };

    const removeFromCart = (itemId: string) => {
        setCart((prev) => prev.filter((i) => i.item.id !== itemId));
    };

    const updateQuantity = (itemId: string, delta: number) => {
        setCart((prev) =>
            prev.map((i) => (i.item.id === itemId ? { ...i, quantity: Math.max(1, i.quantity + delta) } : i))
        );
    };

    const handleAddItem = async (itemData: Omit<MenuItem, 'id'>) => {
        if (!isAdmin) return;
        setError(null);
        try {
            if (editingItem) {
                await updateDiningMenuItem(editingItem.id, itemData);
                setEditingItem(null);
            } else {
                await createDiningMenuItem(itemData);
            }
            setIsAddModalOpen(false);
            await loadDiningData(true);
        } catch (err: any) {
            setError(err?.message || 'Failed to save menu item.');
        }
    };

    const handleEditItem = (item: MenuItem) => {
        if (!isAdmin) return;
        setEditingItem(item);
        setIsAddModalOpen(true);
    };

    const handleDeleteItem = async (id: string) => {
        if (!isAdmin) return;
        if (!window.confirm('Are you sure you want to remove this dish from the menu?')) return;
        setError(null);
        try {
            await deleteDiningMenuItem(id);
            await loadDiningData(true);
        } catch (err: any) {
            setError(err?.message || 'Failed to delete menu item.');
        }
    };

    const openAddModal = () => {
        setEditingItem(null);
        setIsAddModalOpen(true);
    };

    const handleOrderStatusChange = async (
        orderId: string,
        status: 'PENDING' | 'COOKING' | 'DELIVERED' | 'CANCELLED'
    ) => {
        setError(null);
        try {
            await updateDiningOrderStatus(orderId, status);
            await loadDiningData(true);
            if (status === 'DELIVERED' && onOrderDelivered) {
                onOrderDelivered();
            }
        } catch (err: any) {
            setError(err?.message || 'Failed to update order status.');
        }
    };

    const cartTotal = cart.reduce((sum, i) => sum + Number(i.item.price) * i.quantity, 0);

    const handlePlaceOrder = async () => {
        if (!selectedRoomNumber) return alert('Please select an occupied room or Walk-in.');
        if (cart.length === 0) return;

        setIsSubmittingOrder(true);
        setError(null);
        try {
            const isWalkIn = selectedRoomNumber === '__WALK_IN__';
            await placeDiningOrder({
                walkIn: isWalkIn,
                roomNumber: isWalkIn ? undefined : selectedRoomNumber,
                items: cart.map((c) => ({
                    menuItemId: c.item.id,
                    name: c.item.name,
                    price: Number(c.item.price),
                    quantity: c.quantity,
                })),
            });
            setCart([]);
            setIsCartOpen(false);
            setActiveTab('inbox');
            await loadDiningData(true);
        } catch (err: any) {
            setError(err?.message || 'Failed to place dining order.');
        } finally {
            setIsSubmittingOrder(false);
        }
    };

    const pendingCount = incomingOrders.filter((o) => o.statusCode === 'PENDING').length;

    const formatOrderTime = (iso?: string | null) => {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch {
            return '';
        }
    };

    return (
        <div className="flex h-[calc(100vh-2rem)] gap-6 relative">
            <AddFoodModal
                key={editingItem ? editingItem.id : 'new-item'}
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onAdd={handleAddItem}
                initialData={editingItem}
            />

            <div className="flex-1 flex flex-col min-w-0 bg-white/50 backdrop-blur-sm rounded-[2rem] border border-white/40 shadow-sm overflow-hidden relative">
                <div className="p-5 md:p-8 border-b border-slate-100/50 flex flex-col gap-4 md:gap-6 bg-white/50 backdrop-blur-xl sticky top-0 z-10 transition-all">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight font-serif">
                                Dining &amp; Kitchen Queue
                            </h1>
                            <p className="text-slate-500 text-sm font-medium mt-0.5 md:mt-1">
                                Delivered in-room orders auto-post directly to the guest folio
                            </p>
                        </div>

                        <div className="flex items-center gap-2 self-start md:self-auto">
                            <button
                                type="button"
                                onClick={() => loadDiningData(false)}
                                className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                                title="Refresh menu & kitchen queue"
                            >
                                <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
                            </button>

                            <div className="flex bg-slate-100/80 p-1.5 rounded-2xl backdrop-blur-md">
                                <button
                                    onClick={() => setActiveTab('menu')}
                                    className={`flex-1 md:flex-none py-2 px-4 md:py-2.5 md:px-6 rounded-xl text-xs md:text-sm font-bold transition-all shadow-sm ${activeTab === 'menu' ? 'bg-white text-slate-900 shadow-md' : 'text-slate-500 hover:text-slate-700 shadow-none'}`}
                                >
                                    Menu
                                </button>
                                <button
                                    onClick={() => setActiveTab('inbox')}
                                    className={`flex-1 md:flex-none py-2 px-4 md:py-2.5 md:px-6 rounded-xl text-xs md:text-sm font-bold transition-all flex items-center justify-center gap-2 relative ${activeTab === 'inbox' ? 'bg-white text-blue-600 shadow-md' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    <ChefHat size={16} className="md:w-[18px] md:h-[18px]" />
                                    <span className="whitespace-nowrap">Live Orders</span>
                                    {pendingCount > 0 && (
                                        <span className="absolute -top-1 -right-1 w-4 h-4 md:w-5 md:h-5 bg-red-500 text-white text-[10px] flex items-center justify-center rounded-full ring-2 ring-white">
                                            {pendingCount}
                                        </span>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                            <span className="flex items-center gap-2">
                                <AlertCircle size={15} /> {error}
                            </span>
                            <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
                                <X size={15} />
                            </button>
                        </div>
                    )}

                    {activeTab === 'menu' && (
                        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 md:gap-4">
                            <div className="relative flex-1 group">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" size={20} />
                                <input
                                    type="text"
                                    placeholder="Search dishes..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-slate-900 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all font-medium shadow-sm text-sm md:text-base"
                                />
                            </div>

                            <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-hide -mx-1 px-1">
                                <div className="flex gap-2 p-1 bg-white/50 rounded-2xl border border-slate-100">
                                    {CATEGORIES.map((cat) => (
                                        <button
                                            key={cat}
                                            onClick={() => setActiveCategory(cat)}
                                            className={`px-4 py-2 md:px-5 md:py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all ${activeCategory === cat
                                                ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/20'
                                                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                                                }`}
                                        >
                                            {cat}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {isAdmin && (
                                <>
                                    <button
                                        onClick={openAddModal}
                                        className="hidden md:flex py-2.5 px-5 bg-blue-600 text-white rounded-xl font-bold items-center gap-2 hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 active:scale-95 shrink-0 text-sm"
                                    >
                                        <Plus size={18} /> Add Item
                                    </button>
                                    <button
                                        onClick={openAddModal}
                                        className="md:hidden py-2.5 px-4 bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-sm shrink-0 text-sm"
                                    >
                                        <Plus size={16} /> New Dish
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50/30">
                    {activeTab === 'menu' ? (
                        isLoading && menu.length === 0 ? (
                            <div className="py-20 text-center text-sm text-slate-400">Loading menu...</div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6 pb-24 md:pb-0">
                                {filteredItems.map((item) => (
                                    <div key={item.id} className="h-full">
                                        <FoodCard
                                            item={item}
                                            onAdd={addToCart}
                                            onEdit={isAdmin ? () => handleEditItem(item) : undefined}
                                            onDelete={isAdmin ? () => handleDeleteItem(item.id) : undefined}
                                        />
                                    </div>
                                ))}
                            </div>
                        )
                    ) : (
                        <div className="space-y-4 max-w-4xl mx-auto">
                            {incomingOrders.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                                    <UtensilsCrossed size={48} className="mb-4 opacity-50" />
                                    <p>No active orders. Kitchen is quiet.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {incomingOrders.map((order) => (
                                        <div key={order.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                                            <div className="flex justify-between items-start mb-4">
                                                <div>
                                                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                        <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded-md">
                                                            {order.roomNumber === 'Walk-in' ? 'Walk-in' : `Room ${order.roomNumber}`}
                                                        </span>
                                                        <span className="text-slate-600 text-xs font-semibold">{order.guestName}</span>
                                                        <span className="text-slate-400 text-xs font-mono">#{order.id}</span>
                                                    </div>
                                                    <p className="text-xs text-slate-500">{formatOrderTime(order.createdAt)}</p>
                                                </div>
                                                <div className="flex flex-col items-end gap-1">
                                                    <span
                                                        className={`px-3 py-1 rounded-full text-xs font-bold capitalize ${
                                                            order.statusCode === 'PENDING' ? 'bg-orange-100 text-orange-600 animate-pulse' :
                                                            order.statusCode === 'COOKING' ? 'bg-yellow-100 text-yellow-700' :
                                                            order.statusCode === 'DELIVERED' ? 'bg-green-100 text-green-700' :
                                                            'bg-slate-100 text-slate-500'
                                                        }`}
                                                    >
                                                        {order.status}
                                                    </span>
                                                    {order.folioPosted && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                                            <Receipt size={10} /> Posted to Folio
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="space-y-2 mb-4">
                                                {(order.items || []).map((line, idx) => (
                                                    <div key={idx} className="flex justify-between text-sm">
                                                        <span className="text-slate-700 font-medium">
                                                            {line.quantity}x {line.name}
                                                        </span>
                                                        <span className="text-slate-500">
                                                            ₹{Math.round(Number(line.price) * line.quantity)}
                                                        </span>
                                                    </div>
                                                ))}
                                                <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-slate-900">
                                                    <span>Total</span>
                                                    <span>₹{Math.round(Number(order.totalAmount))}</span>
                                                </div>
                                            </div>

                                            {isAdmin && (
                                                <div className="flex gap-2">
                                                    {order.statusCode === 'PENDING' && (
                                                        <>
                                                            <button
                                                                onClick={() => handleOrderStatusChange(order.id, 'COOKING')}
                                                                className="flex-1 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold hover:bg-slate-700 transition-colors"
                                                            >
                                                                Accept &amp; Cook
                                                            </button>
                                                            <button
                                                                onClick={() => handleOrderStatusChange(order.id, 'CANCELLED')}
                                                                className="px-3 py-2 border border-rose-200 text-rose-600 rounded-lg text-xs font-bold hover:bg-rose-50 transition-colors"
                                                            >
                                                                Cancel
                                                            </button>
                                                        </>
                                                    )}
                                                    {order.statusCode === 'COOKING' && (
                                                        <button
                                                            onClick={() => handleOrderStatusChange(order.id, 'DELIVERED')}
                                                            className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                                                        >
                                                            <CheckCircle size={16} /> Mark Delivered &amp; Post to Bill
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {isAdmin && (
                <button
                    onClick={() => setIsCartOpen(true)}
                    className="fixed bottom-6 right-6 z-[100] p-4 bg-slate-900 text-white rounded-full shadow-2xl hover:bg-blue-600 transition-all hover:scale-110 active:scale-95 flex items-center justify-center group border-[3px] border-white/20 backdrop-blur-sm"
                    title="Open Cart"
                >
                    <ShoppingBag size={22} />
                    {cart.length > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-[10px] font-bold ring-2 ring-white animate-bounce">
                            {cart.reduce((sum, i) => sum + i.quantity, 0)}
                        </span>
                    )}
                </button>
            )}

            {isCartOpen && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden relative animate-in zoom-in-95 duration-300 border border-slate-100">
                        <div className="px-6 py-5 border-b border-transparent flex justify-between items-center bg-white sticky top-0 z-20">
                            <div>
                                <h2 className="text-2xl md:text-3xl font-bold text-slate-900" style={{ fontFamily: '"Playfair Display", serif' }}>
                                    Place Dining Order
                                </h2>
                            </div>
                            <button
                                onClick={() => setIsCartOpen(false)}
                                className="p-2 rounded-full hover:bg-slate-50 transition-colors text-slate-400 hover:text-slate-900"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-6 md:p-8 bg-slate-50/30 flex-1 overflow-y-auto custom-scrollbar">
                            <div className="mb-8">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">
                                    Occupied Guest Room
                                </label>
                                <div className="relative group">
                                    <select
                                        value={selectedRoomNumber}
                                        onChange={(e) => setSelectedRoomNumber(e.target.value)}
                                        className="w-full bg-slate-50/50 border-b border-slate-200 focus:border-slate-800 text-slate-800 px-0 py-2 md:py-3 text-sm md:text-base transition-all outline-none appearance-none cursor-pointer"
                                    >
                                        <option value="">Select in-house room...</option>
                                        {occupiedRooms.map((r) => (
                                            <option key={r.roomNumber} value={r.roomNumber}>
                                                Room {r.roomNumber} — {r.guestName}
                                            </option>
                                        ))}
                                        <option value="__WALK_IN__">Walk-in / Non-resident Order</option>
                                    </select>
                                    <div className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                        <ChevronDown size={16} />
                                    </div>
                                </div>
                                {occupiedRooms.length === 0 && (
                                    <p className="text-[11px] text-amber-600 mt-1.5">
                                        No checked-in guests right now. Check in a guest on Today Board or choose Walk-in.
                                    </p>
                                )}
                            </div>

                            <div className="space-y-6">
                                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                                    <h3 className="text-lg md:text-xl text-slate-900 font-medium" style={{ fontFamily: '"Playfair Display", serif' }}>
                                        Order Summary
                                    </h3>
                                    <span className="text-slate-400 text-sm font-medium">{cart.length} Items</span>
                                </div>

                                {cart.length === 0 ? (
                                    <div className="py-8 flex flex-col items-center justify-center text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl">
                                        <ShoppingBag size={24} className="opacity-30" />
                                        <p className="text-sm font-medium text-slate-500">Cart is empty</p>
                                    </div>
                                ) : (
                                    cart.map(({ item, quantity }) => (
                                        <div key={item.id} className="flex gap-4 items-start group">
                                            <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-slate-100 shadow-sm border border-slate-100">
                                                <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                                            </div>

                                            <div className="flex-1 min-w-0 pt-0.5">
                                                <div className="flex justify-between items-start mb-1">
                                                    <p className="font-medium text-slate-900 text-base line-clamp-1">{item.name}</p>
                                                    <p className="font-bold text-slate-900 text-sm">₹{Number(item.price) * quantity}</p>
                                                </div>

                                                <div className="flex justify-between items-center">
                                                    <p className="text-xs text-slate-400">₹{item.price} each</p>

                                                    <div className="flex items-center gap-3">
                                                        <button
                                                            onClick={() => updateQuantity(item.id, -1)}
                                                            className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-900 transition-colors"
                                                        >
                                                            <Minus size={12} strokeWidth={2} />
                                                        </button>
                                                        <span className="text-sm font-bold text-slate-900 w-4 text-center">{quantity}</span>
                                                        <button
                                                            onClick={() => updateQuantity(item.id, 1)}
                                                            className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-900 transition-colors"
                                                        >
                                                            <Plus size={12} strokeWidth={2} />
                                                        </button>
                                                    </div>
                                                </div>
                                                <button
                                                    onClick={() => removeFromCart(item.id)}
                                                    className="text-[10px] font-bold text-red-400 uppercase tracking-wider mt-2 opacity-0 group-hover:opacity-100 transition-opacity"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            <div className="mt-8 pt-6 border-t border-slate-200 space-y-4">
                                <div className="flex justify-between items-center">
                                    <span className="text-slate-500 font-medium text-sm">Total Amount</span>
                                    <span className="text-2xl font-bold text-slate-900" style={{ fontFamily: '"Playfair Display", serif' }}>
                                        ₹{Math.round(cartTotal)}
                                    </span>
                                </div>
                                <button
                                    disabled={cart.length === 0 || !selectedRoomNumber || isSubmittingOrder}
                                    onClick={handlePlaceOrder}
                                    className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold hover:bg-slate-800 transition-colors text-sm shadow-lg disabled:opacity-50 disabled:shadow-none"
                                >
                                    {isSubmittingOrder ? 'Sending to Kitchen...' : 'Confirm Order'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FoodPage;
