(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GridInteraction = api;
})(globalThis, function () {
  'use strict';
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

  function pointerToLevels(x,y,firstRect,lastRect,count) {
    const x0=(firstRect.left+firstRect.right)/2;
    const x1=(lastRect.left+lastRect.right)/2;
    const y0=(firstRect.top+firstRect.bottom)/2;
    const y1=(lastRect.top+lastRect.bottom)/2;
    if (!(count>=2) || !(x1>x0) || !(y1>y0))
      throw new RangeError('Invalid grid geometry');
    const j2=clamp((y-y0)/(y1-y0),0,1)*(count-1);
    const j3=(1-clamp((x-x0)/(x1-x0),0,1))*(count-1);
    return {j2,j3};
  }

  function attachDragSelection(matrix, onSelect,
      elementAtPoint = (x, y) => document.elementFromPoint(x, y),
      onDrag=null,onHoldChange=null) {
    let activePointer = null;
    let lastCell = null;
    let startX=0,startY=0,dragging=false;

    function cellAt(event) {
      const cell = elementAtPoint(event.clientX, event.clientY)?.closest?.('.cell');
      return cell && matrix.contains(cell) ? cell : null;
    }
    function selectAt(event) {
      const cell = cellAt(event);
      if (!cell || cell === lastCell) return;
      lastCell = cell;
      onSelect(Number(cell.dataset.j2), Number(cell.dataset.j3),event);
    }
    function insideMatrix(event) {
      const rect=matrix.getBoundingClientRect?.();
      return rect && event.clientX>=rect.left && event.clientX<=rect.right &&
        event.clientY>=rect.top && event.clientY<=rect.bottom;
    }
    function finish(event) {
      if (event.pointerId !== activePointer) return;
      activePointer = null;
      lastCell = null;
      dragging=false;
      onHoldChange?.(false,event);
      if (matrix.hasPointerCapture?.(event.pointerId))
        matrix.releasePointerCapture(event.pointerId);
    }
    function down(event) {
      if (activePointer !== null || !['mouse','touch','pen'].includes(event.pointerType) ||
          event.button !== 0 || (event.pointerType !== 'mouse' && event.isPrimary === false) ||
          !(cellAt(event) || (onDrag && insideMatrix(event)))) return;
      if (event.pointerType !== 'mouse') event.preventDefault();
      activePointer = event.pointerId;
      startX=event.clientX;startY=event.clientY;
      dragging=!cellAt(event);
      matrix.setPointerCapture(event.pointerId);
      onHoldChange?.(true,event);
      if (dragging) onDrag(event);
      else selectAt(event);
    }
    function move(event) {
      if (event.pointerId !== activePointer) return;
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) { finish(event); return; }
      if (onDrag) {
        if (!dragging && Math.hypot(event.clientX-startX,event.clientY-startY)>=2)
          dragging=true;
        if (dragging) onDrag(event);
      } else selectAt(event);
    }
    function up(event) {
      if (event.pointerId !== activePointer) return;
      if (dragging) onDrag(event);
      else selectAt(event);
      finish(event);
    }
    function lost(event) {
      if (event.pointerId === activePointer) {
        activePointer = null;
        lastCell = null;
        dragging=false;
        onHoldChange?.(false,event);
      }
    }

    matrix.addEventListener('pointerdown', down);
    matrix.addEventListener('pointermove', move);
    matrix.addEventListener('pointerup', up);
    matrix.addEventListener('pointercancel', finish);
    matrix.addEventListener('lostpointercapture', lost);
    return () => {
      matrix.removeEventListener('pointerdown', down);
      matrix.removeEventListener('pointermove', move);
      matrix.removeEventListener('pointerup', up);
      matrix.removeEventListener('pointercancel', finish);
      matrix.removeEventListener('lostpointercapture', lost);
    };
  }
  return {attachDragSelection,pointerToLevels};
});
