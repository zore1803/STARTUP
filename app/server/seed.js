import bcrypt from 'bcryptjs';
import { User, Item, Settings, Stock, Offer, Staff } from './models.js';
import { seedAddons } from './addons.js';
import { seedCategories } from './categories.js';

const menu = [
  ['Flat White', 'Double shot, silky milk', 210, 'Coffee', 'flatwhite'],
  ['Butter Croissant', 'Baked this morning', 180, 'Bakery', 'croissant'],
  ['Citrus Cold Brew', '18-hour steep, orange', 220, 'Cold Brew', 'coldbrew'],
  ['Avocado Toast', 'Sourdough, chilli flakes', 320, 'Breakfast', 'toast'],
  ['Cappuccino', 'Classic, cocoa dusted', 200, 'Coffee', 'cappuccino'],
  ['Blueberry Muffin', 'Soft and warm', 160, 'Bakery', 'muffin'],
];

export async function seed({ email, password, kitchenEmail, kitchenPassword }) {
  if (!(await Item.countDocuments())) {
    await Item.insertMany(menu.map(([name, description, price, category, image]) => ({ name, description, price, category, image })));
  }
  // Sample entries so the dashboard is not empty in a demo. Edit or delete them any time.
  if (!(await Stock.countDocuments())) {
    await Stock.insertMany([['Oat milk', 2, 'L', 8], ['Arabica beans', 1.5, 'kg', 5], ['Butter', 0.8, 'kg', 4], ['Whole milk', 18, 'L', 10], ['Flour', 22, 'kg', 10]]
      .map(([name, qty, unit, min]) => ({ name, qty, unit, min })));
  }
  if (!(await Offer.countDocuments())) {
    await Offer.insertMany([{ title: 'Happy hour', detail: '20% off cold brew, 3–5 pm' }, { title: 'Breakfast combo', detail: 'Toast + coffee for ₹450' }]);
  }
  if (!(await Staff.countDocuments())) {
    await Staff.insertMany([['Aarav', 'Barista', '8 am – 4 pm', true], ['Meera', 'Baker', '6 am – 2 pm', true], ['Kabir', 'Floor', '12 – 10 pm', false]]
      .map(([name, role, shift, onDuty]) => ({ name, role, shift, onDuty })));
  }
  if (!(await Settings.countDocuments())) await Settings.create({});
  await seedAddons();
  await seedCategories();
  if (!(await User.exists({ role: { $ne: 'kitchen' } }))) await User.create({ email, passwordHash: await bcrypt.hash(password, 10) });
  if (kitchenEmail && kitchenPassword && !(await User.exists({ role: 'kitchen' }))) {
    await User.create({ email: kitchenEmail, passwordHash: await bcrypt.hash(kitchenPassword, 10), role: 'kitchen' });
  }
}
