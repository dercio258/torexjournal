async function inspect() {
  const url = 'https://checkout.epay.co.mz/p/01m41teetdnmth3vb33f90b8se';
  const res = await fetch(url);
  const text = await res.text();

  console.log('HTTP Status:', res.status);
  
  // Find all inputs
  const paymentInputs = text.match(/<input[^>]+name=["']payment_type["'][^>]*>/gi);
  console.log('Payment inputs found:', paymentInputs);

  // Find labels or text mentioning m-pesa or emola
  const matches = text.match(/<label[\s\S]*?<\/label>/gi);
  if (matches) {
    console.log('Labels count:', matches.length);
    matches.forEach(m => {
      if (m.toLowerCase().includes('m-pesa') || m.toLowerCase().includes('mola') || m.toLowerCase().includes('emola') || m.toLowerCase().includes('payment_type')) {
        console.log('Matched Label:', m.replace(/\s+/g, ' '));
      }
    });
  }
}

inspect().catch(console.error);
