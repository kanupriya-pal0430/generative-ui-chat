export interface Order {
  id: string;
  item: string;
  steps: Array<{ label: string; done: boolean }>;
  eta: string;
}

const STEPS = ['Ordered', 'Packed', 'Shipped', 'Delivered'];
const make = (id: string, item: string, done: number, eta: string): Order => ({
  id, item, eta, steps: STEPS.map((label, i) => ({ label, done: i < done })),
});

/** Sample data. In a real shop, load orders for the signed-in user only. */
export const ORDERS: Order[] = [
  make('1001', 'Court Classic', 3, 'Tomorrow'),
  make('1002', 'City Backpack', 1, 'In 4 days'),
  make('1003', 'Field Watch', 4, 'Delivered'),
];
