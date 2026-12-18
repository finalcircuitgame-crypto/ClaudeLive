import HomeForms from '@/components/HomeForms';

export default function HomePage() {
  return (
    <main className="home">
      <div className="eyebrow">LIVE VIDEO. DIRECT CONNECTION.</div>
      <h1>
        Your stream.<br />
        <span>Your space.</span>
      </h1>
      <p className="sub">
        Go live with your screen or camera, bring your people together, and talk in real time.
        No accounts, no database, no complicated setup.
      </p>
      <p className="section-label">GET STARTED</p>
      <HomeForms />
      <div className="home-foot">
        <span>Peer-to-peer streaming</span>
        <span>Built-in live chat</span>
        <span>No account required</span>
      </div>
    </main>
  );
}
