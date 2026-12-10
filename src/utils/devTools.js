// src/utils/devTools.js
import { useAuthStore } from '@/store/useAuthStore';
import { isAdminEmail } from '@/services/auth';
import { creditPlayerWallet, setPlayerBalanceInFirestore } from '@/services/firebaseWallet';

function hasAdminPrivilege() {
  const store = useAuthStore.getState();
  return Boolean(store.isAdmin || isAdminEmail(store.user?.email || store.player?.email));
}

export function setupDevTools() {
  if (typeof window === 'undefined') return;

  window.get_user_id = () => {
    if (!hasAdminPrivilege()) return null;
    const store = useAuthStore.getState();
    return (
      store.user?.uid ||
      store.player?.userId ||
      store.player?.uid ||
      localStorage.getItem('windhub_last_user_id') ||
      'guest_player'
    );
  };
  window.getUserId = window.get_user_id;

  window.get_money = async (arg1, arg2) => {
    if (!hasAdminPrivilege()) return null;
    let userId;
    let amount = 50000;

    if (typeof arg1 === 'number') {
      amount = arg1;
      userId = window.get_user_id();
    } else if (typeof arg1 === 'string') {
      userId = arg1;
      amount = typeof arg2 === 'number' ? arg2 : 50000;
    } else {
      userId = window.get_user_id();
    }

    const activeUid =
      useAuthStore.getState().user?.uid || useAuthStore.getState().player?.userId || '';

    if (userId && userId !== 'guest_player') {
      try {
        const res = await creditPlayerWallet(userId, amount, {
          type: 'DEV_CREDIT',
          description: `Admin Console cộng +${amount.toLocaleString()} xu`,
        });
        if (res && typeof res.balance === 'number') {
          if (userId === activeUid) {
            useAuthStore.getState().updateBetBalance(res.balance);
            try {
              localStorage.setItem('windhub_dev_balance', String(res.balance));
            } catch {
              // Ignore storage quota error
            }
          }
          return res.balance;
        }
      } catch {
        // Fallback below
      }
    }

    const current = useAuthStore.getState().betBalance || 0;
    const newBal = current + amount;
    useAuthStore.getState().updateBetBalance(newBal);
    try {
      localStorage.setItem('windhub_dev_balance', String(newBal));
    } catch {
      // Ignore storage quota error
    }
    return newBal;
  };
  window.getMoney = window.get_money;

  window.set_money = async (arg1 = 100000, arg2) => {
    if (!hasAdminPrivilege()) return null;
    let userId;
    let amount;

    if (typeof arg1 === 'string') {
      userId = arg1;
      amount = typeof arg2 === 'number' ? arg2 : 100000;
    } else {
      amount = Number(arg1) || 0;
      userId = window.get_user_id();
    }

    const activeUid =
      useAuthStore.getState().user?.uid || useAuthStore.getState().player?.userId || '';

    if (userId && userId !== 'guest_player') {
      try {
        await setPlayerBalanceInFirestore(userId, amount);
        if (userId === activeUid) {
          useAuthStore.getState().updateBetBalance(amount);
          try {
            localStorage.setItem('windhub_dev_balance', String(amount));
          } catch {
            // Ignore storage quota error
          }
        }
        return amount;
      } catch {
        // Fallback below
      }
    }

    useAuthStore.getState().updateBetBalance(amount);
    try {
      localStorage.setItem('windhub_dev_balance', String(amount));
    } catch {
      // Ignore storage quota error
    }
    return amount;
  };
  window.setMoney = window.set_money;

  window.dev_help = () => {
    if (!hasAdminPrivilege()) return null;
    return [
      'get_user_id() : Lấy mã User ID hiện tại',
      'get_money(50000) : Cộng thêm xu vào ví hiện tại',
      'get_money(userId, 50000) : Cộng xu cho một User ID cụ thể',
      'set_money(100000) : Đặt số dư ví về con số mong muốn',
      'set_money(userId, 100000) : Đặt số dư ví cho một User ID cụ thể',
    ];
  };
}
