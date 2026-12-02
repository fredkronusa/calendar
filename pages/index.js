export async function getServerSideProps() {
  return { redirect: { destination: "/customers", permanent: false } };
}

export default function Home() {
  return null;
}
