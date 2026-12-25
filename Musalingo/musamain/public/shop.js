
        /* ============================================================
           Musalingo — shop page
           ============================================================ */

        // ── SAFE PARSE (fixes crash on corrupted localStorage) ──
        function safeParse(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) return fallback;
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' ? parsed : fallback;
            } catch (err) {
                console.warn(`[shop] Corrupted localStorage for ${key}; using defaults.`, err);
                return fallback;
            }
        }

        // ── SFX GUARDS (fixes crash if sounds.js failed) ──
        function playSfx(name, arg) {
            try {
                if (window.SFX && typeof window.SFX[name] === 'function') {
                    if (arg !== undefined) window.SFX[name](arg);
                    else window.SFX[name]();
                }
            } catch (err) {
                console.warn(`[shop] SFX.${name} failed:`, err);
            }
        }

        /* ============================================================
           SHOP ITEMS
           ============================================================ */
        const SHOP_ITEMS = [
            {
                id: 'heart-1',
                name: '1 Heart',
                description: 'Restore one heart so you can keep studying without waiting.',
                cost: 10,
                badge: 'Quick refill',
                icon: '❤️',
                color: '#ff4b4b',
                category: 'hearts',
                consumable: true
            },
            {
                id: 'heart-full',
                name: 'Full Heart Refill',
                description: 'Top up your hearts back to 5 immediately.',
                cost: 50,
                badge: 'Best value',
                icon: '💖',
                color: '#ff4b4b',
                category: 'hearts',
                consumable: true
            },
            {
                id: 'daily-booster',
                name: 'Daily Booster',
                description: 'Unlock a bonus lesson pack and earn a fresh study boost.',
                cost: 50,
                badge: 'Popular',
                icon: '🚀',
                color: '#a560e8',
                category: 'boosts',
                consumable: false
            },
            {
                id: 'streak-shield',
                name: 'Streak Freeze',
                description: 'Protect your streak from a missed day. Max 3 in inventory.',
                cost: 60,
                badge: 'Protective',
                icon: '❄️',
                color: '#1cb0f6',
                category: 'boosts',
                consumable: false
            },
            {
                id: 'lucky-chest',
                name: 'Lucky Chest',
                description: 'Open a mystery reward chest packed with extra gems and fun.',
                cost: 70,
                badge: 'Mystery',
                icon: '🎁',
                color: '#ff9600',
                category: 'boosts',
                consumable: false
            },
            {
                id: 'theme-pack',
                name: 'Theme Pack',
                description: 'Refresh your app look with a bright neon theme.',
                cost: 80,
                badge: 'New look',
                icon: '🎨',
                color: '#ec96c7',
                category: 'cosmetics',
                consumable: false
            },
            {
                id: 'voice-coach',
                name: 'Voice Coach',
                description: 'Unlock pronunciation practice with extra speaking guidance.',
                cost: 90,
                badge: 'Speaking',
                icon: '🎙️',
                color: '#ff4b4b',
                category: 'boosts',
                consumable: false
            },
            {
                id: 'gold-badge',
                name: 'Gold Badge',
                description: 'Show off a collectible badge on your profile for completed goals.',
                cost: 120,
                badge: 'Premium',
                icon: '🏆',
                color: '#ffc800',
                category: 'cosmetics',
                consumable: false
            }
        ];

        const CATEGORIES = [
            { id: 'all', label: 'All', icon: '✨' },
            { id: 'hearts', label: 'Hearts', icon: '❤️' },
            { id: 'boosts', label: 'Boosts', icon: '⚡' },
            { id: 'cosmetics', label: 'Cosmetics', icon: '🎨' }
        ];

        /* ============================================================
           PROFILE
           ============================================================ */
        function loadProfile() {
            const raw = safeParse('MusalingoProfile', null);
            if (!raw) return defaultProfile();
            const diamonds = Number(raw.diamonds);
            const streak = Number(raw.streak);
            const freezes = Number(raw.streakFreezes);
            const hearts = Number(raw.hearts);
            return {
                ...defaultProfile(),
                ...raw,
                inventory: Array.isArray(raw.inventory) ? raw.inventory : [],
                diamonds: Number.isFinite(diamonds) ? Math.max(0, Math.floor(diamonds)) : 100,
                streak: Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0,
                streakFreezes: Number.isFinite(freezes) ? Math.min(3, Math.max(0, Math.floor(freezes))) : 0,
                streakFreezeDates: Array.isArray(raw.streakFreezeDates)
                    ? raw.streakFreezeDates.filter(d => typeof d === 'string')
                    : [],
                hearts: Number.isFinite(hearts) ? Math.max(0, Math.min(5, Math.floor(hearts))) : 5
            };
        }

        function defaultProfile() {
            return {
                diamonds: 100,
                hearts: 5,
                streak: 0,
                streakFreezes: 0,
                streakFreezeDates: [],
                inventory: []
            };
        }

        function saveProfile(p) {
            try {
                localStorage.setItem('MusalingoProfile', JSON.stringify(p));
            } catch (err) {
                console.warn('[shop] Could not save profile:', err);
            }
        }

        let profile = loadProfile();
        let activeCategory = 'all';

        /* ============================================================
           RENDER
           ============================================================ */

        function renderCategoryTabs() {
            const tabs = document.getElementById('categoryTabs');
            tabs.innerHTML = CATEGORIES.map(cat => `
                <button class="chip ${activeCategory === cat.id ? 'active' : ''}"
                        type="button"
                        data-category="${cat.id}"
                        role="tab"
                        aria-selected="${activeCategory === cat.id}">
                    ${cat.icon} ${cat.label}
                </button>
            `).join('');

            tabs.querySelectorAll('.chip').forEach(chip => {
                chip.addEventListener('click', () => {
                    activeCategory = chip.dataset.category;
                    renderCategoryTabs();
                    renderGrid();
                    playSfx('click');
                });
            });
        }

        function getItemEffectiveCost(item) {
            if (item.id === 'heart-full' && window.Hearts) {
                const missing = Hearts.MAX - Hearts.get();
                return missing <= 0 ? item.cost : missing * Hearts.COST_PER_HEART;
            }
            if (item.id === 'heart-full') {
                const missing = Math.max(0, 5 - Number(profile.hearts) || 5);
                return missing === 0 ? item.cost : missing * 10;
            }
            return item.cost;
        }

        function renderGrid() {
            const grid = document.getElementById('shopGrid');
            const items = activeCategory === 'all'
                ? SHOP_ITEMS
                : SHOP_ITEMS.filter(i => i.category === activeCategory);

            if (!items.length) {
                grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--muted);font-weight:700;">No items in this category yet.</div>';
                return;
            }

            grid.innerHTML = items.map(item => {
                const cost = getItemEffectiveCost(item);
                const owned = !item.consumable && profile.inventory.includes(item.id);
                const freezeLimitReached = item.id === 'streak-shield' && profile.streakFreezes >= 3;
                const heartsFull = item.id === 'heart-full' && profile.hearts >= 5;
                const canAfford = profile.diamonds >= cost;

                // FIX: proper button labels per state
                let buttonLabel;
                let disabled;
                if (owned) {
                    buttonLabel = 'Owned';
                    disabled = true;
                } else if (freezeLimitReached) {
                    buttonLabel = 'Max reached';
                    disabled = true;
                } else if (heartsFull) {
                    buttonLabel = 'Hearts full';
                    disabled = true;
                } else if (!canAfford) {
                    buttonLabel = 'Need more 💎';
                    disabled = true;
                } else {
                    buttonLabel = 'Buy now';
                    disabled = false;
                }

                const buttonClass = owned ? 'btn-mini owned' : 'btn-mini';

                return `
                    <div class="item-card" style="--item-color:${item.color};" data-item-id="${item.id}">
                        <span class="item-badge" style="background:${item.color};">${item.badge}</span>
                        <div class="item-icon" style="background:color-mix(in srgb, ${item.color} 15%, var(--panel));">${item.icon}</div>
                        <h3 class="item-name">${item.name}</h3>
                        <p class="item-desc">${item.description}</p>
                        <div class="item-footer">
                            <span class="item-price"><span class="icon">💎</span>${cost}</span>
                            <button class="${buttonClass}" type="button" data-buy="${item.id}" ${disabled ? 'disabled' : ''}>
                                ${buttonLabel}
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            // Bind buy buttons
            grid.querySelectorAll('[data-buy]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (btn.disabled) return;
                    buyItem(btn.dataset.buy);
                });
            });
        }

        function renderInventory() {
            const container = document.getElementById('inventoryGrid');

            // Build a display list from inventory + streakFreezes
            const items = [];

            // Counted inventory items
            const counts = {};
            (profile.inventory || []).forEach(id => {
                counts[id] = (counts[id] || 0) + 1;
            });

            for (const [id, count] of Object.entries(counts)) {
                const def = SHOP_ITEMS.find(i => i.id === id);
                const name = def ? def.name : id.replace(/-/g, ' ');
                const icon = def ? def.icon : '📦';
                items.push({
                    icon,
                    label: `${name}${count > 1 ? ` ×${count}` : ''}`
                });
            }

            // Streak freezes
            const freezes = Math.min(3, Math.max(0, Number(profile.streakFreezes) || 0));
            if (freezes > 0) {
                items.push({ icon: '❄️', label: `Streak Freeze ×${freezes}` });
            }

            // Hearts (always show)
            items.unshift({ icon: '❤️', label: `Hearts ×${profile.hearts}` });
            // Diamonds
            items.unshift({ icon: '💎', label: `Diamonds ×${profile.diamonds}` });

            if (items.length === 0) {
                container.innerHTML = '<span class="inventory-empty">Your inventory is empty. Buy something above!</span>';
                return;
            }

            container.innerHTML = items.map(i => `
                <span class="inventory-chip"><span>${i.icon}</span><span>${i.label}</span></span>
            `).join('');
        }

        function updateBalance() {
            document.getElementById('diamondBalance').textContent = profile.diamonds;
        }

        /* ============================================================
           PURCHASE
           ============================================================ */

        function buyItem(itemId) {
            // FIX: safeParse instead of raw JSON.parse
            const settings = safeParse('MusalingoSettings', {});
            if (settings.noGamification) {
                showToast('Purchases are disabled in settings.', 'error');
                return;
            }

            const item = SHOP_ITEMS.find(i => i.id === itemId);
            if (!item) return;

            // Reload profile to avoid stale state
            profile = loadProfile();

            // Guard: already owned
            if (!item.consumable && profile.inventory.includes(item.id) && item.id !== 'streak-shield') {
                showToast(`${item.name} is already in your collection.`, 'error');
                playSfx('error');
                return;
            }

            // Guard: streak freeze max
            if (item.id === 'streak-shield' && profile.streakFreezes >= 3) {
                showToast('You can only hold up to 3 Streak Freezes at once.', 'error');
                playSfx('error');
                return;
            }

            // FIX: heart purchases go through hearts.js
            // This fixes the "0 hearts + enough diamonds" bug
            if (item.id === 'heart-1' || item.id === 'heart-full') {
                if (!window.Hearts) {
                    showToast('Heart system unavailable. Reload the page.', 'error');
                    playSfx('error');
                    return;
                }

                const count = item.id === 'heart-1' ? 1 : Hearts.MAX;
                const missing = Hearts.MAX - Hearts.get();

                if (missing <= 0) {
                    showToast('Your hearts are already full.', 'error');
                    playSfx('error');
                    return;
                }

                const result = Hearts.buy(count);
                if (!result.ok) {
                    showToast(result.message, 'error');
                    playSfx('error');
                    return;
                }

                profile = loadProfile();
                updateBalance();
                renderGrid();
                renderInventory();
                showToast(result.message, 'success');
                playSfx('cashRegister');
                return;
            }

            // Guard: can't afford (non-heart items)
            const cost = item.cost;
            if (profile.diamonds < cost) {
                const short = cost - profile.diamonds;
                showToast(`You need ${short} more 💎 to buy ${item.name}.`, 'error');
                playSfx('error');
                return;
            }

            // Charge
            profile.diamonds -= cost;

            // Apply effect
            if (item.id === 'streak-shield') {
                profile.streakFreezes = Math.min(3, (profile.streakFreezes || 0) + 1);
            } else {
                profile.inventory.push(item.id);
            }

            saveProfile(profile);
            updateBalance();
            renderGrid();
            renderInventory();
            showToast(`Purchased ${item.name}!`, 'success');
            playSfx('cashRegister');
        }

        /* applyConsumable removed — heart purchases now use Hearts.buy() from hearts.js */

        /* ============================================================
           TOAST
           ============================================================ */
        let toastTimer;
        function showToast(message, type = '') {
            const toast = document.getElementById('toast');
            toast.textContent = message;
            toast.className = 'toast show' + (type ? ` ${type}` : '');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
                toast.classList.remove('show');
            }, 2800);
        }

        /* ============================================================
           STORAGE SYNC
           ============================================================ */
        window.addEventListener('storage', (event) => {
            if (event.key === 'MusalingoProfile') {
                profile = loadProfile();
                updateBalance();
                renderGrid();
                renderInventory();
            }
        });

        /* ============================================================
           BOOT
           ============================================================ */
        function boot() {
            updateBalance();
            renderCategoryTabs();
            renderGrid();
            renderInventory();
        }

        boot();
    