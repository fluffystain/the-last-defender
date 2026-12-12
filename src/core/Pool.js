/** Fixed-capacity object pool. Objects are created up front and recycled. */
export class Pool {
  constructor(factory, size, { grow = true, maxSize = size * 3 } = {}) {
    this.factory = factory;
    this.items = [];
    this.free = [];
    this.grow = grow;
    this.maxSize = maxSize;
    for (let i = 0; i < size; i++) this._create();
  }
  _create() {
    const obj = this.factory(this.items.length);
    this.items.push(obj);
    this.free.push(obj);
    return obj;
  }
  acquire() {
    if (this.free.length === 0) {
      if (!this.grow || this.items.length >= this.maxSize) return null;
      this._create();
    }
    return this.free.pop();
  }
  release(obj) {
    if (this.free.indexOf(obj) === -1) this.free.push(obj);
  }
  get activeCount() { return this.items.length - this.free.length; }
  get size() { return this.items.length; }
}
