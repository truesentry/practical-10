export class BookingService {
  #bookings = new Map();
  #payments = new Map();
  #nextId = 1;

  constructor(notifier) {
    this.notifier = notifier;
  }

  book(user, slot) {
    if (this.#isOccupied(slot)) throw new Error('Slot occupied');
    const activeCount = this.#activeBookings().filter(booking => booking.user === user).length;
    if (activeCount >= 3) throw new Error('Booking limit reached');

    const booking = { id: this.#nextId++, user, slot, active: true };
    this.#bookings.set(booking.id, booking);
    this.notifier?.send({ type: 'booking.created', id: booking.id, user, slot });
    return { ...booking };
  }

  cancel(id, now) {
    const booking = this.#requireActive(id);
    if (booking.slot - now < 2 * 60 * 60 * 1000) throw new Error('Too late to cancel');
    booking.active = false;
  }

  move(id, newSlot) {
    const booking = this.#requireActive(id);
    if (booking.slot === newSlot) return { ...booking };
    if (this.#isOccupied(newSlot)) throw new Error('Slot occupied');
    booking.slot = newSlot;
    return { ...booking };
  }

  pay(id, charge) {
    this.#requireActive(id);
    const existing = this.#payments.get(id);
    if (existing) return existing;

    const payment = Promise.resolve().then(() => charge(id)).catch(error => {
      this.#payments.delete(id);
      throw error;
    });
    this.#payments.set(id, payment);
    return payment;
  }

  #activeBookings() {
    return [...this.#bookings.values()].filter(booking => booking.active);
  }

  #isOccupied(slot) {
    return this.#activeBookings().some(booking => booking.slot === slot);
  }

  #requireActive(id) {
    const booking = this.#bookings.get(id);
    if (!booking?.active) throw new Error('No active booking');
    return booking;
  }
}
