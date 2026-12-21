/**
 * Keys that type something: a character, Backspace / Delete, or a key the input method is composing with
 * ("Process"). Switching input mode (英数 / かな, 半角/全角, Caps Lock), Shift, Ctrl, Alt, Tab, Enter and
 * the like are not typing and are left out of the timing.
 */
export const isTypingKey = (e: { key: string }) => e.key.length === 1 || e.key === "Process" || e.key === "Backspace" || e.key === "Delete";
