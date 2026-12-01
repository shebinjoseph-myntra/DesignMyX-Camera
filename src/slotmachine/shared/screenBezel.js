/** Parallel rounded contours retain the same rubber rim width through each corner. */
export function screenBezel(depth,band=.075){
 const innerTop=.18,innerBottom=.04;
 return {innerTop,innerBottom,outerTop:innerTop+band,outerBottom:innerBottom+band,
  rimZ:depth/2+.075,rimDepth:.075,rimBevel:.008,
  imageZ:depth/2+.09,glassZ:depth/2+.094,glossZ:depth/2+.096};
}
