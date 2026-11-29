// Remotion shim - provides staticFile for GLTF loading
export function staticFile(path) {
    // For local files, we need to serve them via a local server
    // For now, return a data URL or the path directly
    // Since we're using file:// protocol, this won't work for GLTF loading
    // We'll handle this by providing an empty kit
    console.warn('staticFile called for:', path);
    return path;
}