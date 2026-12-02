const positions = {
  steel: '0 -28px', green: '-50px -28px', blue: '-100px -28px',
  gold: '0 -77px', carbon: '-50px -77px', iridium: '-100px -77px',
};

export function FrameArtFilter({ id }) {
  return (
    <svg className="shop-art-filters" width="0" height="0" aria-hidden="true">
      <filter id={id}>
        <feComponentTransfer>
          <feFuncA type="linear" slope="1.25" intercept="-.25" />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

export function FrameArt({ name, filterId }) {
  return <span className="shop-frame-art" style={{ backgroundPosition: positions[name], filter: `url(#${filterId})` }} aria-hidden="true" />;
}
