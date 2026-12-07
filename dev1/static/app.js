// --- Global Application State ---
let state = {
    categories: [],
    products: [],
    cart: [],
    orders: [],
    selectedCategoryId: null,
    searchQuery: '',
    isLoggedIn: false,
    isAdmin: false,
    user: null, // { id, username, email, is_admin }
    editingProductId: null,
    activeSection: 'catalog'
};

// --- Initialization on Page Load ---
document.addEventListener('DOMContentLoaded', async () => {
    lucide.createIcons();
    await Promise.all([loadCategories(), loadProducts()]);
    await checkSession();
});

// --- Universal HTTP Client ---
async function apiFetch(url, options = {}) {
    options.credentials = 'include';
    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
        options.headers = { ...options.headers, 'Content-Type': 'application/json' };
        options.body = JSON.stringify(options.body);
    }

    const response = await fetch(url, options);
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        let errorMsg = 'An error occurred while processing your request';
        if (typeof data?.detail === 'string') {
            errorMsg = data.detail;
        } else if (Array.isArray(data?.detail)) {
            errorMsg = data.detail.map(e => e.msg).join(', ');
        }
        const err = new Error(errorMsg);
        err.status = response.status;
        throw err;
    }
    return data;
}

// --- Verify Current Session (JWT Cookie) ---
async function checkSession() {
    try {
        const me = await apiFetch('/user/me');
        state.isLoggedIn = true;
        state.isAdmin = Boolean(me.is_admin);
        state.user = me;
        localStorage.setItem('is_logged_in', 'true');
        localStorage.setItem('is_admin', state.isAdmin ? 'true' : 'false');
        await loadCart();
    } catch (_) {
        state.isLoggedIn = false;
        state.isAdmin = false;
        state.user = null;
        state.cart = [];
        localStorage.removeItem('is_logged_in');
        localStorage.removeItem('is_admin');
    }
    updateAuthUI();
    renderProducts();
    renderCart();
}

// --- Section Navigation ---
function openProtectedSection(sectionName) {
    if (!state.isLoggedIn) {
        showToast('Please sign in to access this section', 'error');
        openAuthModal('login');
        return;
    }
    showSection(sectionName);
}

function showSection(sectionName) {
    if ((sectionName === 'cart' || sectionName === 'profile') && !state.isLoggedIn) {
        openAuthModal('login');
        return;
    }
    if (sectionName === 'admin' && !state.isAdmin) {
        showToast('Admin privileges required', 'error');
        return;
    }

    state.activeSection = sectionName;

    const sections = ['catalog', 'cart', 'profile', 'admin'];
    sections.forEach(name => {
        const el = document.getElementById(`${name}Section`);
        if (el) el.classList.toggle('hidden', name !== sectionName);

        const navBtn = document.getElementById(`nav-${name}`);
        if (navBtn && name !== 'admin') {
            if (name === sectionName) {
                navBtn.classList.add('text-indigo-600', 'bg-indigo-50', 'font-semibold');
                navBtn.classList.remove('text-slate-600');
            } else {
                navBtn.classList.remove('text-indigo-600', 'bg-indigo-50', 'font-semibold');
                navBtn.classList.add('text-slate-600');
            }
        }
    });

    if (sectionName === 'cart') loadCart();
    if (sectionName === 'profile') {
        renderUserProfile();
        loadOrders();
    }
    if (sectionName === 'admin') {
        renderAdminDashboard();
    }
    lucide.createIcons();
}

// --- Auth Modal (Sign In / Sign Up) ---
function openAuthModal(tab = 'login') {
    const modal = document.getElementById('authModal');
    modal.classList.remove('hidden');
    switchAuthTab(tab);
    lucide.createIcons();
}

function closeAuthModal() {
    document.getElementById('authModal').classList.add('hidden');
}

function switchAuthTab(tab) {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const tabLoginBtn = document.getElementById('tabLoginBtn');
    const tabRegisterBtn = document.getElementById('tabRegisterBtn');

    if (tab === 'login') {
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
        tabLoginBtn.className = 'w-1/2 py-2 rounded-lg text-sm font-bold transition bg-white text-slate-900 shadow-xs';
        tabRegisterBtn.className = 'w-1/2 py-2 rounded-lg text-sm font-bold transition text-slate-500 hover:text-slate-800';
    } else {
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
        tabRegisterBtn.className = 'w-1/2 py-2 rounded-lg text-sm font-bold transition bg-white text-slate-900 shadow-xs';
        tabLoginBtn.className = 'w-1/2 py-2 rounded-lg text-sm font-bold transition text-slate-500 hover:text-slate-800';
    }
}

// --- Toast Notifications ---
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const styles = {
        error: 'bg-red-600 text-white',
        success: 'bg-emerald-600 text-white',
        info: 'bg-slate-800 text-white'
    };
    const icons = {
        error: 'alert-circle',
        success: 'check-circle-2',
        info: 'info'
    };

    toast.className = `${styles[type] || styles.info} px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-sm font-medium transition-all duration-300 transform translate-y-2 opacity-0 pointer-events-auto`;
    toast.innerHTML = `
        <i data-lucide="${icons[type] || 'info'}" class="w-4 h-4 shrink-0"></i>
        <span>${escapeHtml(message)}</span>
    `;

    const container = document.getElementById('toastContainer');
    container.appendChild(toast);
    lucide.createIcons();

    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
    });

    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// --- Update Header & Navigation UI Based on Auth State ---
function updateAuthUI() {
    const userMenu = document.getElementById('userMenu');
    const guestMenu = document.getElementById('guestMenu');
    const navProfile = document.getElementById('nav-profile');
    const navAdmin = document.getElementById('nav-admin');

    if (state.isLoggedIn && state.user) {
        userMenu.classList.remove('hidden');
        userMenu.classList.add('flex');
        guestMenu.classList.add('hidden');
        navProfile.classList.remove('hidden');
        navProfile.classList.add('flex');

        const initial = (state.user.username || state.user.email || 'U')[0].toUpperCase();
        document.getElementById('navAvatar').innerText = initial;
        document.getElementById('navUsername').innerText = state.user.username || 'User';
        document.getElementById('navEmail').innerText = state.user.email || '';

        const roleBadge = document.getElementById('navRoleBadge');
        if (state.isAdmin) {
            roleBadge.classList.remove('hidden');
            navAdmin.classList.remove('hidden');
            navAdmin.classList.add('flex');
        } else {
            roleBadge.classList.add('hidden');
            navAdmin.classList.add('hidden');
            navAdmin.classList.remove('flex');
        }
    } else {
        userMenu.classList.add('hidden');
        userMenu.classList.remove('flex');
        guestMenu.classList.remove('hidden');
        navProfile.classList.add('hidden');
        navProfile.classList.remove('flex');
        navAdmin.classList.add('hidden');
        navAdmin.classList.remove('flex');
    }
    updateCartBadges();
    lucide.createIcons();
}

function renderUserProfile() {
    if (!state.user) return;
    const initial = (state.user.username || state.user.email || 'U')[0].toUpperCase();
    document.getElementById('profileAvatar').innerText = initial;
    document.getElementById('profileUsername').innerText = state.user.username;
    document.getElementById('profileEmail').innerText = state.user.email;

    const badge = document.getElementById('profileRoleBadge');
    const adminBtn = document.getElementById('profileAdminBtn');
    if (state.isAdmin) {
        badge.innerText = 'Administrator';
        badge.className = 'inline-block mt-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800';
        adminBtn.classList.remove('hidden');
        adminBtn.classList.add('flex');
    } else {
        badge.innerText = 'Customer';
        badge.className = 'inline-block mt-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700';
        adminBtn.classList.add('hidden');
        adminBtn.classList.remove('flex');
    }
}

// --- Authentication Handlers (Sign In / Sign Up / Sign Out) ---
async function handleLogin(e) {
    e.preventDefault();
    try {
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;

        await apiFetch('/user/login', {
            method: 'POST',
            body: { email, password }
        });

        document.getElementById('loginForm').reset();
        closeAuthModal();
        await checkSession();
        showToast(`Welcome back, ${state.user?.username || email}!`, 'success');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    try {
        const username = document.getElementById('regUsername').value.trim();
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;

        await apiFetch('/user/registration', {
            method: 'POST',
            body: { username, email, password }
        });

        document.getElementById('registerForm').reset();
        showToast('Account created! Please sign in.', 'success');
        switchAuthTab('login');
        document.getElementById('loginEmail').value = email;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function logout() {
    try {
        await apiFetch('/user/logout', { method: 'POST' });
    } catch (_) {
        // Ignore error if token already expired
    }
    state.isLoggedIn = false;
    state.isAdmin = false;
    state.user = null;
    state.cart = [];
    state.orders = [];
    localStorage.clear();
    updateAuthUI();
    renderProducts();
    showSection('catalog');
    showToast('You have signed out');
}

// --- Categories & Products ---
async function loadCategories() {
    try {
        state.categories = await apiFetch('/categories/');
        renderCategoryFilters();
        renderAdminCategorySelect();
        renderAdminCategoriesList();
        updateAdminStats();
    } catch (err) {
        console.error('Failed to load categories:', err);
    }
}

function getCategoryName(categoryId) {
    const cat = state.categories.find(c => c.id === categoryId);
    return cat ? cat.name : `Category #${categoryId}`;
}

function renderCategoryFilters() {
    const container = document.getElementById('categoryFilters');
    if (!container) return;

    const allBtn = `
        <button onclick="filterCategory(null)" class="px-4 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
            state.selectedCategoryId === null
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
        }">
            All Products (${state.products.length})
        </button>
    `;

    const catBtns = state.categories.map(c => {
        const count = state.products.filter(p => p.category_id === c.id).length;
        const active = state.selectedCategoryId === c.id;
        return `
            <button onclick="filterCategory(${c.id})" class="px-4 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }">
                ${escapeHtml(c.name)} <span class="opacity-70 ml-0.5">(${count})</span>
            </button>
        `;
    }).join('');

    container.innerHTML = allBtn + catBtns;
}

function filterCategory(catId) {
    state.selectedCategoryId = catId;
    renderCategoryFilters();
    renderProducts();
}

async function loadProducts() {
    try {
        let url = '/products/?limit=100';
        if (state.searchQuery) {
            url += `&search=${encodeURIComponent(state.searchQuery)}`;
        }
        state.products = await apiFetch(url);
        renderCategoryFilters();
        renderProducts();
        renderAdminProductsTable();
        updateAdminStats();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

let searchDebounce;
function handleSearch() {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
        state.searchQuery = document.getElementById('searchInput').value.trim();
        loadProducts();
    }, 250);
}

function getCartItemForProduct(productId) {
    return state.cart.find(item => item.product_id === productId);
}

function renderProducts() {
    const grid = document.getElementById('productsGrid');
    if (!grid) return;

    let filtered = [...state.products];
    if (state.selectedCategoryId !== null) {
        filtered = filtered.filter(p => p.category_id === state.selectedCategoryId);
    }

    const sortBy = document.getElementById('sortSelect')?.value || 'default';
    if (sortBy === 'price_asc') filtered.sort((a, b) => Number(a.price) - Number(b.price));
    if (sortBy === 'price_desc') filtered.sort((a, b) => Number(b.price) - Number(a.price));
    if (sortBy === 'stock_desc') filtered.sort((a, b) => b.stock - a.stock);

    if (filtered.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full bg-white rounded-2xl border border-slate-200 p-12 text-center">
                <div class="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <i data-lucide="package-search" class="w-6 h-6"></i>
                </div>
                <h3 class="text-base font-bold text-slate-800">No products found</h3>
                <p class="text-sm text-slate-500 mt-1">Try changing the category filter or search query</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    grid.innerHTML = filtered.map(p => {
        const inCart = getCartItemForProduct(p.id);
        const outOfStock = p.stock <= 0;
        const catName = getCategoryName(p.category_id);

        let actionButtonHtml = '';
        if (state.isLoggedIn && inCart) {
            actionButtonHtml = `
                <div class="flex items-center bg-indigo-50 border border-indigo-200 rounded-xl overflow-hidden">
                    <button onclick="changeProductCartQty(${inCart.id}, ${inCart.quantity - 1})" class="px-2.5 py-1.5 text-indigo-700 hover:bg-indigo-100 font-bold transition">-</button>
                    <span class="px-2.5 text-xs font-bold text-indigo-700">${inCart.quantity} in cart</span>
                    <button onclick="changeProductCartQty(${inCart.id}, ${inCart.quantity + 1})" ${inCart.quantity >= p.stock ? 'disabled' : ''} class="px-2.5 py-1.5 text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 font-bold transition">+</button>
                </div>
            `;
        } else {
            actionButtonHtml = `
                <button onclick="addToCart(${p.id})" ${outOfStock ? 'disabled' : ''}
                    class="px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                        outOfStock
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                    }">
                    <i data-lucide="shopping-cart" class="w-4 h-4"></i>
                    ${outOfStock ? 'Out of Stock' : 'Add to Cart'}
                </button>
            `;
        }

        return `
            <div class="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition flex flex-col overflow-hidden group">
                <div class="relative h-48 bg-slate-100 overflow-hidden">
                    <img src="${escapeHtml(p.image_url) || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=60'}"
                         alt="${escapeHtml(p.title)}"
                         onerror="this.src='https://via.placeholder.com/400x300?text=No+Image'"
                         class="w-full h-full object-cover group-hover:scale-105 transition duration-300">
                    <span class="absolute top-3 left-3 bg-white/90 backdrop-blur-xs text-slate-700 text-[11px] font-semibold px-2.5 py-1 rounded-lg shadow-xs">
                        ${escapeHtml(catName)}
                    </span>
                    ${state.isAdmin ? `
                        <div class="absolute top-3 right-3 flex gap-1.5">
                            <button onclick="editProduct(${p.id})" title="Edit product" class="p-1.5 bg-white/90 hover:bg-white text-indigo-600 rounded-lg shadow-xs transition">
                                <i data-lucide="pencil" class="w-4 h-4"></i>
                            </button>
                            <button onclick="deleteProduct(${p.id})" title="Delete product" class="p-1.5 bg-white/90 hover:bg-white text-red-600 rounded-lg shadow-xs transition">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                        </div>
                    ` : ''}
                </div>

                <div class="p-4 flex flex-col flex-grow">
                    <h3 class="font-bold text-slate-900 text-base line-clamp-1">${escapeHtml(p.title)}</h3>
                    <p class="text-xs text-slate-500 line-clamp-2 mt-1 mb-4 flex-grow">${escapeHtml(p.description) || 'No description provided'}</p>

                    <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 mt-auto">
                        <div>
                            <span class="text-lg font-extrabold text-slate-900">$${Number(p.price).toFixed(2)}</span>
                            <span class="block text-[11px] font-medium ${outOfStock ? 'text-red-500' : 'text-emerald-600'}">
                                ${outOfStock ? 'Out of stock' : `In stock: ${p.stock}`}
                            </span>
                        </div>
                        ${actionButtonHtml}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    lucide.createIcons();
}

// --- Shopping Cart (Authenticated Users Only) ---
async function loadCart() {
    if (!state.isLoggedIn) {
        state.cart = [];
        updateCartBadges();
        return;
    }
    try {
        state.cart = await apiFetch('/cart/');
        updateCartBadges();
        renderCart();
        renderProducts();
    } catch (err) {
        console.error('Failed to load cart:', err);
    }
}

function updateCartBadges() {
    const badge = document.getElementById('cartBadge');
    const badgeMobile = document.getElementById('cartBadgeMobile');
    const totalItems = state.cart.reduce((acc, item) => acc + item.quantity, 0);

    [badge, badgeMobile].forEach(el => {
        if (!el) return;
        if (state.isLoggedIn && totalItems > 0) {
            el.innerText = totalItems;
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    });
}

function renderCart() {
    const container = document.getElementById('cartContent');
    if (!container) return;

    if (!state.isLoggedIn) {
        container.innerHTML = `
            <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4">
                <p class="text-slate-600 font-medium">Please sign in to use your shopping cart</p>
                <button onclick="openAuthModal('login')" class="bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold">Sign In</button>
            </div>
        `;
        return;
    }

    if (state.cart.length === 0) {
        container.innerHTML = `
            <div class="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
                <div class="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                    <i data-lucide="shopping-cart" class="w-7 h-7"></i>
                </div>
                <div>
                    <h3 class="text-lg font-bold text-slate-900">Your cart is empty</h3>
                    <p class="text-sm text-slate-500 mt-1">Explore the catalog and add items you like</p>
                </div>
                <button onclick="showSection('catalog')" class="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl text-sm font-bold transition">
                    Browse Catalog
                </button>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    const totalItems = state.cart.reduce((acc, item) => acc + item.quantity, 0);
    const totalSum = state.cart.reduce((sum, item) => sum + (Number(item.product.price) * item.quantity), 0);

    container.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <!-- Cart Items List -->
            <div class="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100">
                ${state.cart.map(item => {
                    const lineTotal = Number(item.product.price) * item.quantity;
                    return `
                        <div class="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div class="flex items-center gap-4">
                                <img src="${escapeHtml(item.product.image_url) || 'https://via.placeholder.com/80'}"
                                     onerror="this.src='https://via.placeholder.com/80?text=Item'"
                                     class="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0">
                                <div>
                                    <h4 class="font-bold text-slate-900">${escapeHtml(item.product.title)}</h4>
                                    <p class="text-xs text-slate-500 mt-0.5">Unit price: $${Number(item.product.price).toFixed(2)} • Stock: ${item.product.stock}</p>
                                </div>
                            </div>

                            <div class="flex items-center justify-between sm:justify-end gap-4">
                                <div class="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                                    <button onclick="updateCartQty(${item.id}, ${item.quantity - 1})" class="px-3 py-1.5 text-slate-600 hover:bg-slate-200 font-bold transition">−</button>
                                    <span class="px-3.5 text-sm font-bold text-slate-900">${item.quantity}</span>
                                    <button onclick="updateCartQty(${item.id}, ${item.quantity + 1})" ${item.quantity >= item.product.stock ? 'disabled' : ''} class="px-3 py-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-40 font-bold transition">+</button>
                                </div>

                                <div class="text-right min-w-[80px]">
                                    <span class="font-extrabold text-slate-900">$${lineTotal.toFixed(2)}</span>
                                </div>

                                <button onclick="removeFromCart(${item.id})" title="Remove from cart" class="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition">
                                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                                </button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>

            <!-- Order Summary & Checkout -->
            <div class="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4 sticky top-24">
                <h3 class="text-lg font-bold text-slate-900">Order Summary</h3>
                <div class="space-y-2 text-sm border-b border-slate-100 pb-4">
                    <div class="flex justify-between text-slate-500">
                        <span>Items in cart</span>
                        <span class="font-semibold text-slate-800">${totalItems}</span>
                    </div>
                    <div class="flex justify-between text-slate-500">
                        <span>Shipping</span>
                        <span class="text-emerald-600 font-semibold">Free</span>
                    </div>
                </div>
                <div class="flex justify-between items-baseline">
                    <span class="text-sm font-semibold text-slate-600">Total:</span>
                    <span class="text-2xl font-extrabold text-indigo-600">$${totalSum.toFixed(2)}</span>
                </div>
                <button onclick="checkout()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl text-sm font-bold shadow-sm transition flex items-center justify-center gap-2">
                    <i data-lucide="check-circle" class="w-4 h-4"></i> Place Order
                </button>
            </div>
        </div>
    `;
    lucide.createIcons();
}

async function addToCart(productId) {
    if (!state.isLoggedIn) {
        showToast('Please sign in to add items to your cart', 'info');
        openAuthModal('login');
        return;
    }
    try {
        await apiFetch('/cart/add', {
            method: 'POST',
            body: { product_id: productId, quantity: 1 }
        });
        showToast('Added to cart', 'success');
        await loadCart();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function changeProductCartQty(itemId, newQty) {
    if (newQty <= 0) {
        await removeFromCart(itemId);
        return;
    }
    await updateCartQty(itemId, newQty);
}

async function updateCartQty(itemId, newQty) {
    if (newQty <= 0) {
        await removeFromCart(itemId);
        return;
    }
    try {
        await apiFetch(`/cart/${itemId}`, {
            method: 'PATCH',
            body: { quantity: newQty }
        });
        await loadCart();
    } catch (err) {
        showToast(err.message, 'error');
        await loadCart();
    }
}

async function removeFromCart(itemId) {
    try {
        await apiFetch(`/cart/${itemId}`, { method: 'DELETE' });
        showToast('Item removed from cart');
        await loadCart();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function checkout() {
    try {
        await apiFetch('/orders/', { method: 'POST' });
        showToast('Order placed successfully!', 'success');
        await Promise.all([loadCart(), loadProducts()]);
        showSection('profile');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// --- Order History & Account Statistics ---
async function loadOrders() {
    if (!state.isLoggedIn) return;
    try {
        state.orders = await apiFetch('/orders/');
        renderOrders();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function getProductTitleById(productId) {
    const p = state.products.find(prod => prod.id === productId);
    return p ? p.title : `Product #${productId}`;
}

function renderOrders() {
    const container = document.getElementById('ordersList');
    if (!container) return;

    const totalOrders = state.orders.length;
    const totalSpent = state.orders.reduce((sum, o) => sum + Number(o.total_price), 0);

    const countEl = document.getElementById('profileOrdersCount');
    const spentEl = document.getElementById('profileTotalSpent');
    if (countEl) countEl.innerText = totalOrders;
    if (spentEl) spentEl.innerText = `$${totalSpent.toFixed(2)}`;

    if (totalOrders === 0) {
        container.innerHTML = `
            <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                <p class="font-bold text-slate-800">No orders yet</p>
                <p class="text-xs text-slate-500">Once you place an order from your cart, it will appear here</p>
            </div>
        `;
        return;
    }

    container.innerHTML = state.orders.map(o => `
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div class="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-2">
                <div>
                    <span class="font-bold text-slate-900">Order #${o.id}</span>
                    <span class="text-xs text-slate-400 block">${new Date(o.created_at).toLocaleString('en-US')}</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="px-2.5 py-1 text-xs font-bold rounded-full ${
                        o.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }">
                        ${o.status === 'pending' ? 'Pending' : escapeHtml(o.status)}
                    </span>
                    <span class="text-lg font-extrabold text-indigo-600">$${Number(o.total_price).toFixed(2)}</span>
                </div>
            </div>
            <div class="divide-y divide-slate-50 text-sm">
                ${o.items.map(i => `
                    <div class="py-1.5 flex justify-between items-center text-slate-600">
                        <span class="font-medium text-slate-800">${escapeHtml(getProductTitleById(i.product_id))} <span class="text-slate-400 font-normal">× ${i.quantity}</span></span>
                        <span class="font-semibold text-slate-900">$${(Number(i.price) * i.quantity).toFixed(2)}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

// --- Admin Panel ---
function renderAdminDashboard() {
    updateAdminStats();
    renderAdminCategorySelect();
    renderAdminCategoriesList();
    renderAdminProductsTable();
    lucide.createIcons();
}

function updateAdminStats() {
    const catEl = document.getElementById('adminStatCategories');
    const prodEl = document.getElementById('adminStatProducts');
    const stockEl = document.getElementById('adminStatStock');

    if (catEl) catEl.innerText = state.categories.length;
    if (prodEl) prodEl.innerText = state.products.length;
    if (stockEl) {
        const totalStock = state.products.reduce((acc, p) => acc + (Number(p.stock) || 0), 0);
        stockEl.innerText = totalStock;
    }
}

function renderAdminCategorySelect() {
    const select = document.getElementById('prodCategory');
    if (!select) return;
    const currentVal = select.value;
    select.innerHTML = `<option value="">Select a category</option>` + state.categories.map(c => `
        <option value="${c.id}">${escapeHtml(c.name)}</option>
    `).join('');
    if (currentVal) select.value = currentVal;
}

function renderAdminCategoriesList() {
    const list = document.getElementById('adminCategoriesList');
    if (!list) return;

    if (state.categories.length === 0) {
        list.innerHTML = `<p class="text-xs text-slate-400 py-2">No categories created yet</p>`;
        return;
    }

    list.innerHTML = state.categories.map(c => {
        const prodCount = state.products.filter(p => p.category_id === c.id).length;
        return `
            <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                    <span class="text-sm font-semibold text-slate-800">${escapeHtml(c.name)}</span>
                    <span class="text-xs text-slate-400 ml-1.5">(ID: ${c.id}, products: ${prodCount})</span>
                </div>
                <button onclick="handleDeleteCategory(${c.id})" title="Delete category" class="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition">
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
            </div>
        `;
    }).join('');
    lucide.createIcons();
}

function renderAdminProductsTable() {
    const tbody = document.getElementById('adminProductsTable');
    if (!tbody) return;

    if (state.products.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="py-8 text-center text-slate-400 text-sm">No products in database yet</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = state.products.map(p => `
        <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-4 font-mono text-xs text-slate-400">#${p.id}</td>
            <td class="py-3 px-4">
                <div class="flex items-center gap-3">
                    <img src="${escapeHtml(p.image_url) || 'https://via.placeholder.com/40'}"
                         onerror="this.src='https://via.placeholder.com/40?text=P'"
                         class="w-9 h-9 rounded-lg object-cover bg-slate-100 shrink-0">
                    <div>
                        <div class="font-semibold text-slate-900">${escapeHtml(p.title)}</div>
                        <div class="text-xs text-slate-400 line-clamp-1 max-w-xs">${escapeHtml(p.description) || '—'}</div>
                    </div>
                </div>
            </td>
            <td class="py-3 px-4">
                <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">${escapeHtml(getCategoryName(p.category_id))}</span>
            </td>
            <td class="py-3 px-4 font-bold text-slate-900">$${Number(p.price).toFixed(2)}</td>
            <td class="py-3 px-4">
                <span class="font-semibold ${p.stock > 0 ? 'text-emerald-600' : 'text-red-600'}">${p.stock}</span>
            </td>
            <td class="py-3 px-4 text-right">
                <div class="inline-flex items-center gap-1">
                    <button onclick="editProduct(${p.id})" class="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition" title="Edit">
                        <i data-lucide="pencil" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteProduct(${p.id})" class="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
    lucide.createIcons();
}

async function handleCreateCategory(e) {
    e.preventDefault();
    const name = document.getElementById('catName').value.trim();
    if (!name) return;
    try {
        await apiFetch('/categories/', { method: 'POST', body: { name } });
        showToast('Category added!', 'success');
        document.getElementById('catName').value = '';
        await loadCategories();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function handleDeleteCategory(categoryId) {
    if (!confirm('Are you sure you want to delete this category?')) return;
    try {
        await apiFetch(`/categories/${categoryId}`, { method: 'DELETE' });
        showToast('Category deleted', 'success');
        if (state.selectedCategoryId === categoryId) {
            state.selectedCategoryId = null;
        }
        await Promise.all([loadCategories(), loadProducts()]);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function handleCreateProduct(e) {
    e.preventDefault();
    const productData = {
        title: document.getElementById('prodTitle').value.trim(),
        description: document.getElementById('prodDesc').value.trim() || null,
        price: parseFloat(document.getElementById('prodPrice').value),
        stock: parseInt(document.getElementById('prodStock').value, 10),
        image_url: document.getElementById('prodImage').value.trim() || null,
        category_id: parseInt(document.getElementById('prodCategory').value, 10)
    };

    try {
        if (state.editingProductId) {
            await updateProduct(state.editingProductId, productData);
            resetProductForm();
        } else {
            await apiFetch('/products/', { method: 'POST', body: productData });
            showToast('Product created!', 'success');
            document.getElementById('createProductForm').reset();
            await loadProducts();
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function editProduct(productId) {
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    state.editingProductId = productId;

    document.getElementById('prodTitle').value = product.title;
    document.getElementById('prodDesc').value = product.description || '';
    document.getElementById('prodPrice').value = product.price;
    document.getElementById('prodStock').value = product.stock;
    document.getElementById('prodImage').value = product.image_url || '';
    document.getElementById('prodCategory').value = product.category_id;

    document.getElementById('productFormTitle').innerHTML = `<i data-lucide="pencil" class="w-5 h-5 text-amber-600"></i> Edit Product #${productId}`;
    document.getElementById('submitProductBtn').innerText = 'Save Changes';
    document.getElementById('cancelEditBtn').classList.remove('hidden');

    showSection('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetProductForm() {
    state.editingProductId = null;
    const form = document.getElementById('createProductForm');
    if (form) form.reset();
    document.getElementById('productFormTitle').innerHTML = `<i data-lucide="package-plus" class="w-5 h-5 text-indigo-600"></i> Add New Product`;
    document.getElementById('submitProductBtn').innerText = 'Create Product';
    document.getElementById('cancelEditBtn').classList.add('hidden');
    lucide.createIcons();
}

async function updateProduct(productId, updatedData) {
    await apiFetch(`/products/${productId}`, {
        method: 'PUT',
        body: updatedData
    });
    showToast('Product updated!', 'success');
    await loadProducts();
}

async function deleteProduct(productId) {
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
        await apiFetch(`/products/${productId}`, { method: 'DELETE' });
        showToast('Product deleted', 'success');
        await loadProducts();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function handleSetupDb() {
    if (!confirm('WARNING! This will drop and recreate all database tables. Do you want to continue?')) return;
    try {
        await apiFetch('/setup_db', { method: 'POST' });
        showToast('Database reset successfully', 'success');
        await logout();
        await Promise.all([loadCategories(), loadProducts()]);
    } catch (err) {
        showToast(err.message, 'error');
    }
}
