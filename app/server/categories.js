// The owner's own menu categories: list, add, rename, delete.
import { Category, Item, Counter } from './models.js';

export async function seedCategories() {
  // Only once, so categories the owner deletes do not come back after a restart.
  if (await Counter.exists({ _id: 'categories-added' })) return;
  const names = new Set(['Coffee', 'Bakery', 'Breakfast', 'Cold Brew', ...(await Item.distinct('category'))]);
  for (const name of names) await Category.create({ name });
  await Counter.create({ _id: 'categories-added', value: 1 });
}

export function categoryRoutes(app, owner, BadRequest) {
  // A name must be filled in and not already used, whatever the capital letters.
  async function cleanName(value, ownId) {
    const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > 30) throw new BadRequest('Give the category a name of up to 30 letters');
    if (name.toLowerCase() === 'all') throw new BadRequest('“All” is already used by the menu');
    const same = await Category.findOne({ name }).collation({ locale: 'en', strength: 2 });
    if (same && same.id !== ownId) throw new BadRequest(`You already have “${same.name}”`);
    return name;
  }
  const find = async (id) => (/^[a-f0-9]{24}$/i.test(id) && (await Category.findById(id))) || null;

  app.get('/api/categories', owner, async (req, res) => res.json(await Category.find().sort('_id')));

  app.post('/api/categories', owner, async (req, res) =>
    res.status(201).json(await Category.create({ name: await cleanName(req.body?.name) })));

  app.patch('/api/categories/:id', owner, async (req, res) => {
    const category = await find(req.params.id);
    if (!category) return res.status(404).json({ error: 'Not found' });
    const before = category.name;
    category.name = await cleanName(req.body?.name, category.id);
    await category.save();
    // Menu items follow the new name.
    await Item.updateMany({ category: before }, { category: category.name });
    res.json(category);
  });

  app.delete('/api/categories/:id', owner, async (req, res) => {
    const category = await find(req.params.id);
    if (!category) return res.status(404).json({ error: 'Not found' });
    const used = await Item.countDocuments({ category: category.name });
    if (used) throw new BadRequest(`Move or rename first: ${used} menu item${used > 1 ? 's are' : ' is'} in “${category.name}”`);
    await category.deleteOne();
    res.json({ ok: true });
  });
}
