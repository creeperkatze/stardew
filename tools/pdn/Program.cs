using System;
using System.IO;
using System.Runtime.Loader;
using System.Text.Json;
using PaintDotNet;

static class Program
{
	const string Usage = """
		usage: pdn dump <pdn folder> <out folder>    every .pdn into a layer folder of the same relative path
		       pdn write <layer folder> <out.pdn>    a document from a layer folder
		""";

	static int Main(string[] args)
	{
		if (args.Length != 3 || args[0] is not ("dump" or "write"))
		{
			Console.Error.WriteLine(Usage);
			return 2;
		}
		var paintDotNet = Environment.GetEnvironmentVariable("PAINTDOTNET_DIR") ?? @"C:\Program Files\paint.net";
		AssemblyLoadContext.Default.Resolving += (context, name) =>
		{
			var path = Path.Combine(paintDotNet, name.Name + ".dll");
			return File.Exists(path) ? context.LoadFromAssemblyPath(path) : null;
		};
		if (args[0] == "write")
		{
			Write(args[1], args[2]);
			return 0;
		}
		foreach (var pdn in Directory.EnumerateFiles(args[1], "*.pdn", SearchOption.AllDirectories))
		{
			var relative = Path.GetRelativePath(args[1], pdn);
			Dump(pdn, Path.Combine(args[2], Path.ChangeExtension(relative, null)));
			Console.WriteLine(relative.Replace('\\', '/'));
		}
		return 0;
	}

	record LayerInfo(string Name, bool Visible, int Opacity, string BlendMode);
	record DocumentInfo(int Width, int Height, LayerInfo[] Layers);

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
			JsonSerializer.Serialize(new DocumentInfo(document.Width, document.Height, layers)));
	}

	static unsafe void Write(string dir, string pdn)
	{
		var info = JsonSerializer.Deserialize<DocumentInfo>(File.ReadAllText(Path.Combine(dir, "layers.json")));
		using var document = new Document(info.Width, info.Height);
		var row = info.Width * 4;
		for (int i = 0; i < info.Layers.Length; i++)
		{
			var meta = info.Layers[i];
			var pixels = File.ReadAllBytes(Path.Combine(dir, i + ".bgra"));
			if (pixels.Length != (long)row * info.Height)
				throw new InvalidDataException($"{i}.bgra has {pixels.Length} bytes, expected {(long)row * info.Height}");
			var layer = new BitmapLayer(info.Width, info.Height)
			{
				Name = meta.Name,
				Visible = meta.Visible,
				Opacity = (byte)meta.Opacity,
				BlendMode = Enum.Parse<LayerBlendMode>(meta.BlendMode),
			};
			fixed (byte* source = pixels)
				for (int y = 0; y < info.Height; y++)
					Buffer.MemoryCopy(source + (long)y * row, layer.Surface.GetRowPointerUnchecked(y), row, row);
			document.Layers.Add(layer);
		}
		using var stream = File.Create(pdn);
		document.SaveToStream(stream);
	}
}
