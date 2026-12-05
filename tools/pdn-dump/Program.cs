using System;
using System.IO;
using System.Runtime.Loader;
using System.Text.Json;
using PaintDotNet;

static class Program
{
	static int Main(string[] args)
	{
		if (args.Length != 2)
		{
			Console.Error.WriteLine("usage: pdn-dump <pdn folder> <out folder>");
			return 2;
		}
		var paintDotNet = Environment.GetEnvironmentVariable("PAINTDOTNET_DIR") ?? @"C:\Program Files\paint.net";
		AssemblyLoadContext.Default.Resolving += (context, name) =>
		{
			var path = Path.Combine(paintDotNet, name.Name + ".dll");
			return File.Exists(path) ? context.LoadFromAssemblyPath(path) : null;
		};
		foreach (var pdn in Directory.EnumerateFiles(args[0], "*.pdn", SearchOption.AllDirectories))
		{
			var relative = Path.GetRelativePath(args[0], pdn);
			Dump(pdn, Path.Combine(args[1], Path.ChangeExtension(relative, null)));
			Console.WriteLine(relative.Replace('\\', '/'));
		}
		return 0;
	}

	record LayerInfo(string Name, bool Visible, int Opacity, string BlendMode);

	static unsafe void Dump(string pdn, string outDir)
	{
		Directory.CreateDirectory(outDir);
		using var stream = File.OpenRead(pdn);
		using var document = Document.FromStream(stream);
		var layers = new LayerInfo[document.Layers.Count];
		for (int i = 0; i < layers.Length; i++)
		{
			var layer = (BitmapLayer)document.Layers[i];
			var surface = layer.Surface;
			layers[i] = new LayerInfo(layer.Name, layer.Visible, layer.Opacity, layer.BlendMode.ToString());
			var row = surface.Width * 4;
			var pixels = new byte[(long)row * surface.Height];
			fixed (byte* target = pixels)
				for (int y = 0; y < surface.Height; y++)
					Buffer.MemoryCopy(surface.GetRowPointerUnchecked(y), target + (long)y * row, row, row);
			File.WriteAllBytes(Path.Combine(outDir, i + ".bgra"), pixels);
		}
		File.WriteAllText(Path.Combine(outDir, "layers.json"),
			JsonSerializer.Serialize(new { document.Width, document.Height, Layers = layers }));
	}
}
