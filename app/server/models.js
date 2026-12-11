import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'kitchen'], default: 'admin' },
}));

// One choice (e.g. "Large") and a group of choices (e.g. "Size") on a product.
const option = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  price: { type: Number, min: 0, max: 10000, default: 0 },
  isDefault: { type: Boolean, default: false },
  available: { type: Boolean, default: true },
});
const optionGroup = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  type: { type: String, enum: ['single', 'multiple'], default: 'single' },
  required: { type: Boolean, default: false },
  min: { type: Number, min: 0, max: 20, default: 0 },
  max: { type: Number, min: 1, max: 20, default: 1 },
  options: { type: [option], validate: (list) => list.length >= 1 && list.length <= 30 },
});

export const Category = model('Category', new Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
}));

export const Item = model('Item', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 120, default: '' },
  price: { type: Number, required: true, min: 1, max: 100000 },
  category: { type: String, required: true, trim: true, maxlength: 30 }, // one of the owner's categories
  image: { type: String, default: 'hero' },
  available: { type: Boolean, default: true },
  options: { type: [optionGroup], validate: (list) => list.length <= 12 },
  diet: { type: String, enum: ['', 'Vegetarian', 'Vegan', 'Contains egg', 'Non-vegetarian'], default: '' },
  allergens: [{ type: String, trim: true, maxlength: 30 }],
}));

export const Order = model('Order', new Schema({
  number: { type: Number, required: true },
  customer: { type: String, required: true, trim: true, maxlength: 60 },
  phone: String, // 10 digits; orders placed before this was added have none
  table: { type: String, trim: true, maxlength: 20, default: 'Takeaway' },
  lines: [{ name: String, price: Number, qty: Number, addons: [String], note: String, _id: false }],
  track: { type: String, index: true }, // secret code the customer uses to follow the order
  total: { type: Number, required: true },
  status: { type: String, enum: ['new', 'preparing', 'ready', 'served'], default: 'new' },
  demo: Boolean,
}, { timestamps: true }));

export const Reservation = model('Reservation', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  phone: { type: String, required: true, trim: true, match: /^[0-9+\- ]{7,16}$/ },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  time: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
  guests: { type: Number, required: true, min: 1, max: 20 },
  status: { type: String, enum: ['pending', 'confirmed', 'cancelled'], default: 'pending' },
  demo: Boolean,
}, { timestamps: true }));

export const Settings = model('Settings', new Schema({
  cafeName: { type: String, trim: true, maxlength: 40, default: 'The Daily Brew' },
  accent: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: '#5F7F5F' },
}));

export const Stock = model('Stock', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  qty: { type: Number, required: true, min: 0, max: 100000 },
  unit: { type: String, required: true, trim: true, maxlength: 10 },
  min: { type: Number, required: true, min: 0, max: 100000 },
}));

export const Offer = model('Offer', new Schema({
  title: { type: String, required: true, trim: true, maxlength: 60 },
  detail: { type: String, required: true, trim: true, maxlength: 120 },
  active: { type: Boolean, default: true },
}));

export const Addon = model('Addon', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  price: { type: Number, required: true, min: 0, max: 10000 },
  category: { type: String, required: true, enum: ['Coffee', 'Cold Brew', 'Bakery', 'Breakfast', 'Pairing'] },
  available: { type: Boolean, default: true },
}));

export const Staff = model('Staff', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  role: { type: String, required: true, trim: true, maxlength: 40 },
  shift: { type: String, trim: true, maxlength: 40, default: '' },
  onDuty: { type: Boolean, default: false },
}));

export const Photo = model('Photo', new Schema({
  item: { type: Schema.Types.ObjectId, required: true },
  data: { type: Buffer, required: true },
}));

export const Counter = model('Counter', new Schema({ _id: String, value: Number }));
