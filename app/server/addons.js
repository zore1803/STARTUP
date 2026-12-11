import { Addon, Counter, Item } from './models.js';

// Starting add-ons by category. Used once to give each product its first options.
const samples = {
  Coffee: [['Extra shot', 50], ['Oat milk', 40], ['Vanilla syrup', 30], ['Whipped cream', 30]],
  'Cold Brew': [['Extra shot', 50], ['Vanilla syrup', 30], ['Less ice', 0]],
  Bakery: [['Warm it up', 0], ['Butter & jam', 30], ['Chocolate dip', 40]],
  Breakfast: [['Extra egg', 40], ['Extra avocado', 70], ['Cheese', 40]],
};
// Sample labels for the built-in dishes. The owner must check these against their own recipes.
const labels = {
  flatwhite: ['Vegetarian', ['Milk']],
  cappuccino: ['Vegetarian', ['Milk']],
  coldbrew: ['Vegan', []],
  croissant: ['Vegetarian', ['Gluten', 'Milk']],
  toast: ['Contains egg', ['Gluten', 'Egg']],
  muffin: ['Contains egg', ['Gluten', 'Milk', 'Egg']],
};
const pairings = [['Garlic Bread', 99], ['Classic Cold Coffee', 129], ['Chocolate Brownie', 119], ['Cheese Dip', 39]];

// Runs a step a single time, so things the owner deletes do not come back after a restart.
async function once(name, step) {
  if (await Counter.exists({ _id: name })) return;
  await step();
  await Counter.create({ _id: name, value: 1 });
}

export async function seedAddons() {
  await once('options-added', async () => {
    // Keep any add-ons the owner already edited.
    const edited = await Addon.find({ category: { $ne: 'Pairing' } }).sort('_id');
    const used = await Counter.exists({ _id: 'addons-added' });
    for (const item of await Item.find()) {
      if (item.options.length) continue;
      const extras = used
        ? edited.filter((a) => a.category === item.category).map((a) => [a.name, a.price])
        : samples[item.category] || [];
      const groups = [];
      if (['Coffee', 'Cold Brew'].includes(item.category)) {
        groups.push({ name: 'Size', type: 'single', required: true, min: 1, max: 1, options: [{ name: 'Regular', price: 0, isDefault: true }, { name: 'Large', price: 60 }] });
      }
      if (extras.length) {
        groups.push({ name: 'Add-ons', type: 'multiple', required: false, min: 0, max: Math.min(3, extras.length), options: extras.map(([name, price]) => ({ name, price })) });
      }
      item.options = groups;
      const label = labels[item.image];
      if (label) [item.diet, item.allergens] = label;
      await item.save();
    }
  });
  await once('pairings-added', () => Addon.insertMany(pairings.map(([name, price]) => ({ name, price, category: 'Pairing' }))));
}

// "Goes perfectly with" extras that can be added from any product.
export const loadPairings = () => Addon.find({ category: 'Pairing', available: true }).sort('_id');

// Works out what the customer picked for one product. Names and prices always come
// from the database; the browser only sends option ids.
export function chooseOptions(item, ids, fail) {
  const groups = item.options || [];
  // No choice sent at all means "as it comes": use the defaults.
  const wanted = Array.isArray(ids)
    ? new Set(ids.map(String))
    : new Set(groups.flatMap((g) => g.options.filter((o) => o.isDefault && o.available).map((o) => o.id)));
  const chosen = [];
  for (const group of groups) {
    const picked = group.options.filter((o) => wanted.has(o.id));
    if (picked.some((o) => !o.available)) fail(`Something you picked for ${item.name} is sold out`);
    const open = group.options.filter((o) => o.available).length;
    const least = Math.min(open, group.required ? Math.max(1, group.min) : group.min);
    const most = group.type === 'single' ? 1 : group.max || group.options.length;
    if (picked.length < least) fail(`Please choose ${group.name.toLowerCase()} for ${item.name}`);
    if (picked.length > most) fail(`You can pick at most ${most} for ${group.name}`);
    chosen.push(...picked);
  }
  if (chosen.length !== wanted.size) fail(`The options for ${item.name} have changed. Please add it again`);
  return chosen;
}
