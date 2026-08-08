import { Pie } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
ChartJS.register(ArcElement, Tooltip, Legend);

export default function CategoryChart({ categories }) {
  const labels = Object.keys(categories);
  const values = labels.map(k => (categories[k] || 0) / 100);
  const data = {
    labels,
    datasets: [
      {
        label: 'Spend (₹)',
        data: values,
        backgroundColor: [
          '#60a5fa','#34d399','#fbbf24','#f87171','#a78bfa','#fb7185','#22d3ee','#c084fc'
        ]
      }
    ]
  };
  return (
    <div className="bg-white p-4 rounded border">
      <h3 className="font-semibold mb-2">Category-wise Distribution</h3>
      <Pie data={data} />
    </div>
  );
}



