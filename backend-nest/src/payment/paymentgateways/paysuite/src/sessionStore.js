const fs = require('fs');
const path = require('path');

const DEFAULT_STATE_FILE = path.resolve(__dirname, '../.paysuite-sessions.json');

class PaySuiteSessionStore {
  constructor(filePath) {
    this.filePath = String(
      filePath || process.env.PAYSUITE_STATE_FILE || DEFAULT_STATE_FILE,
    ).trim();
    this.state = {
      version: 1,
      updatedAt: new Date().toISOString(),
      pending: {},
      completed: {},
    };
  }

  ensureDir() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.state = {
          version: 1,
          updatedAt: new Date().toISOString(),
          pending: {},
          completed: {},
        };
        return this.state;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        this.state = {
          version: 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          pending:
            parsed.pending && typeof parsed.pending === 'object' ? { ...parsed.pending } : {},
          completed:
            parsed.completed && typeof parsed.completed === 'object'
              ? { ...parsed.completed }
              : {},
        };
      }
    } catch (err) {
      console.warn(
        `[PaySuiteSessionStore] Failed to load ${this.filePath}, resetting state: ${err.message}`,
      );
      this.state = {
        version: 1,
        updatedAt: new Date().toISOString(),
        pending: {},
        completed: {},
      };
    }
    return this.state;
  }

  persist() {
    try {
      this.ensureDir();
      this.state.updatedAt = new Date().toISOString();
      const serialized = JSON.stringify(this.state, null, 2);
      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, serialized, 'utf8');
      try {
        fs.renameSync(tmpPath, this.filePath);
      } catch (renameErr) {
        if (renameErr.code === 'EPERM' || renameErr.code === 'EBUSY' || renameErr.code === 'EEXIST') {
          fs.writeFileSync(this.filePath, serialized, 'utf8');
          try {
            fs.unlinkSync(tmpPath);
          } catch {}
        } else {
          try {
            fs.unlinkSync(tmpPath);
          } catch {}
          throw renameErr;
        }
      }
    } catch (err) {
      console.warn(`[PaySuiteSessionStore] Persist failed (${this.filePath}): ${err.message}`);
    }
  }

  upsertPending(record = {}) {
    const id = String(record.checkoutId || record.checkout_id || '').trim();
    if (!id) return null;
    const clean = {
      checkoutId: id,
      paysuiteReference: record.paysuiteReference || record.paysuite_reference || null,
      externalReference: record.externalReference || record.external_reference || null,
      callbackUrl: record.callbackUrl || record.callback_url || '',
      checkoutUrl:
        record.checkoutUrl ||
        record.checkout_url ||
        `https://paysuite.tech/checkout/${encodeURIComponent(id)}`,
      method: record.method || 'mpesa',
      paymentType: record.paymentType || record.payment_type || 'M',
      amount: Number(record.amount || 0),
      currency: record.currency || 'MZN',
      submittedAt: record.submittedAt || record.submitted_at || new Date().toISOString(),
      expiresAt: Number(record.expiresAt || Date.now() + 180000),
    };
    this.state.pending[id] = clean;
    this.persist();
    return clean;
  }

  removePending(checkoutId) {
    const id = String(checkoutId || '').trim();
    if (!id || !(id in this.state.pending)) return false;
    delete this.state.pending[id];
    this.persist();
    return true;
  }

  upsertCompleted(snapshot = {}) {
    const id = String(snapshot.checkout_id || snapshot.checkoutId || '').trim();
    if (!id) return null;
    delete this.state.pending[id];
    const clean = {
      ...snapshot,
      checkout_id: id,
      cachedAt: Number(snapshot.cachedAt || Date.now()),
    };
    this.state.completed[id] = clean;
    this.persist();
    return clean;
  }

  listPending() {
    return Object.values(this.state.pending);
  }

  listCompleted() {
    return Object.values(this.state.completed);
  }

  prune(completedTtlMs = 30 * 60 * 1000) {
    const now = Date.now();
    let changed = false;
    for (const [id, item] of Object.entries(this.state.completed)) {
      if (!item || now - Number(item.cachedAt || 0) > completedTtlMs) {
        delete this.state.completed[id];
        changed = true;
      }
    }
    if (changed) {
      this.persist();
    }
    return changed;
  }
}

module.exports = { PaySuiteSessionStore, DEFAULT_STATE_FILE };
