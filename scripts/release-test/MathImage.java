import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;

class MathImage {
    public static void main(String[] args) throws Exception {
        int id = args.length == 0 ? 0 : Integer.parseInt(args[0]);
        // The 960 x 1280 portrait preview scales the landscape sensor by
        // 4/3 from its top left. Only the first 720 x 960 pixels are visible.
        BufferedImage image = new BufferedImage(1280, 960, BufferedImage.TYPE_INT_RGB);
        Graphics2D canvas = image.createGraphics();
        canvas.setColor(Color.WHITE);
        canvas.fillRect(0, 0, image.getWidth(), image.getHeight());
        if (id > 0) {
            BufferedImage original = ImageIO.read(new File("calclab-math.png"));
            canvas.translate(360, 480);
            canvas.scale(0.75, 0.75);
            boolean sideways = id > 8;
            if (sideways) canvas.rotate(-Math.PI / 2);
            double scale = Math.min((sideways ? 1120. : 840.) / original.getWidth(),
                                    (sideways ? 840. : 1120.) / original.getHeight());
            canvas.scale(scale, scale);
            canvas.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            canvas.drawImage(original, -original.getWidth()/2, -original.getHeight()/2, null);
            canvas.dispose();
            ImageIO.write(image, "png", new File("camera-sensor.png"));
            return;
        }
        canvas.setColor(Color.BLACK);
        canvas.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 108));
        canvas.drawString("12 + 30", (1280 - canvas.getFontMetrics().stringWidth("12 + 30")) / 2, 515);
        ImageIO.write(image, "png", new File("calclab-math.png"));
        // The Android back sensor is mounted 90 degrees from portrait.
        canvas.setColor(Color.WHITE);
        canvas.fillRect(0, 0, image.getWidth(), image.getHeight());
        canvas.setColor(Color.BLACK);
        canvas.rotate(-Math.PI / 2, 640, 480);
        canvas.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 165));
        canvas.drawString("12 + 30", (1280 - canvas.getFontMetrics().stringWidth("12 + 30")) / 2, 535);
        canvas.dispose();
        ImageIO.write(image, "png", new File("camera-sensor.png"));
    }
}
