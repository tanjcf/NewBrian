export const CAT_SVG = `
<svg class="cat" viewBox="0 0 160 190" xmlns="http://www.w3.org/2000/svg">
  <ellipse class="shadow" cx="80" cy="178" rx="40" ry="7"/>
  <g class="puppet">
    <g class="tail">
      <path class="tail-base" d="M112 118 C142 108 154 78 140 58"/>
      <path class="tail-tip" d="M140 58 C134 42 118 36 108 40"/>
    </g>
    <g class="ear ear-l ear-boy">
      <path d="M42 72 L30 24 L70 60 Z"/>
      <path class="ear-in" d="M44 66 L36 36 L62 58 Z"/>
    </g>
    <g class="ear ear-r ear-boy">
      <path d="M118 72 L130 24 L90 60 Z"/>
      <path class="ear-in" d="M116 66 L124 36 L98 58 Z"/>
    </g>
    <g class="ear ear-l ear-girl">
      <ellipse class="ear-shell" cx="46" cy="46" rx="16" ry="22"/>
      <ellipse class="ear-in" cx="48" cy="52" rx="8" ry="12"/>
      <path class="ear-tip" d="M40 30 Q46 16 58 28"/>
    </g>
    <g class="ear ear-r ear-girl">
      <ellipse class="ear-shell" cx="114" cy="46" rx="16" ry="22"/>
      <ellipse class="ear-in" cx="112" cy="52" rx="8" ry="12"/>
      <path class="ear-tip" d="M120 30 Q114 16 102 28"/>
    </g>
    <g class="body-group">
      <ellipse class="body" cx="80" cy="108" rx="54" ry="60"/>
      <ellipse class="belly" cx="80" cy="124" rx="34" ry="30"/>
    </g>
    <g class="face">
      <ellipse class="spot" cx="80" cy="70" rx="8" ry="7"/>
      <g class="eye eye-l"><ellipse cx="62" cy="90" rx="5.2" ry="7.2"/></g>
      <g class="eye eye-r"><ellipse cx="98" cy="90" rx="5.2" ry="7.2"/></g>
      <ellipse class="blush blush-l" cx="48" cy="104" rx="9" ry="5.5"/>
      <ellipse class="blush blush-r" cx="112" cy="104" rx="9" ry="5.5"/>
      <ellipse class="nose" cx="80" cy="102" rx="3.4" ry="2.5"/>
      <path class="mouth boy-mouth" d="M72 114 Q80 120 88 114"/>
      <path class="mouth girl-mouth" d="M70 112 Q80 124 90 112"/>
      <path class="whisker" d="M28 102 H48 M26 110 H48 M112 102 H132 M112 110 H134"/>
    </g>
    <g class="scarf">
      <path d="M42 96 Q80 118 118 96 Q124 108 80 128 Q36 108 42 96 Z"/>
      <path class="scarf-end" d="M96 120 Q118 138 108 156"/>
      <circle class="scarf-knot" cx="100" cy="122" r="7"/>
    </g>
    <!-- girl/boy both use scarf only; bib retired -->
    <g class="bib" display="none">
      <path d="M54 108 Q80 168 106 108 Q80 122 54 108 Z"/>
      <circle class="bib-knot" cx="80" cy="108" r="5"/>
    </g>
    <g class="arms">
      <ellipse class="arm arm-l" cx="30" cy="122" rx="11" ry="15"/>
      <ellipse class="arm arm-r" cx="130" cy="122" rx="11" ry="15"/>
    </g>
    <g class="legs">
      <g class="leg leg-l">
        <ellipse cx="60" cy="156" rx="13" ry="16"/>
        <ellipse class="paw" cx="60" cy="168" rx="14" ry="7"/>
      </g>
      <g class="leg leg-r">
        <ellipse cx="100" cy="156" rx="13" ry="16"/>
        <ellipse class="paw" cx="100" cy="168" rx="14" ry="7"/>
      </g>
    </g>
  </g>
</svg>
`;

export function mountCat(el) {
  el.innerHTML = CAT_SVG;
}
