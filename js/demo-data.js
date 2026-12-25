const dish = (id, name, description, category, price, vegType, extra = {}) => ({
  id, name, description, category, price, vegType, available: true, image: null, ...extra
});

const photo = (name) => ({ image: `./assets/stock/${name}.webp` });

export const DEMO_MENU = {
  restaurantName: 'Restaurant Name',
  tagline: 'From the tawa, fresh to your table.',
  timings: '',
  currency: '₹',
  categories: ['Tiffin', 'Dosas', 'Meals', 'Coffee'],
  items: [
    dish('item_001', 'Idli Vada Combo', 'Two idlis, one vada & sambar', 'Tiffin', 80, 'veg', photo('idli-vada')),
    dish('item_002', 'Medu Vada', 'Crisp lentil fritters (2 pcs)', 'Tiffin', 60, 'veg'),
    dish('item_003', 'Ven Pongal', 'Rice and lentils with pepper & ghee', 'Tiffin', 85, 'veg', { available: false }),
    dish('item_004', 'Masala Dosa', 'Potato masala, chutney & sambar', 'Dosas', 120, 'veg', photo('masala-dosa')),
    dish('item_005', 'Plain Dosa', 'Crisp rice and lentil crêpe', 'Dosas', 90, 'veg'),
    dish('item_006', 'Egg Dosa', 'Crisp dosa with a griddled egg', 'Dosas', 110, 'egg'),
    dish('item_007', 'Chicken Meals', 'Rice, chicken curry & sides', 'Meals', 210, 'nonveg'),
    dish('item_008', 'Veg Meals', 'Rice, sambar, poriyal & curd', 'Meals', 160, 'veg'),
    dish('item_009', 'Filter Coffee', 'South Indian filter kaapi', 'Coffee', 40, 'veg', photo('filter-coffee'))
  ]
};

export const DEMO_MENU_KEY = 'rbs.demo.menu';

export function readDemoMenu() {
  const saved = localStorage.getItem(DEMO_MENU_KEY);
  return saved ? JSON.parse(saved) : structuredClone(DEMO_MENU);
}
