---
slug: towards-realistic-scene-generation-with-lidar-diffusion-models
title: Towards Realistic Scene Generation with LiDAR Diffusion Models
order: 4
featured: true
date: "2024-04-02"
links:
  - label: Website
    url: https://lidar-diffusion.github.io
  - label: Video
    url: https://www.youtube.com/watch?v=Vj7DubNZnDo
  - label: PDF
    url: https://arxiv.org/pdf/2404.00815.pdf
  - label: ArXiv
    url: https://arxiv.org/abs/2404.00815
  - label: Code
    url: https://github.com/hancyran/LiDAR-Diffusion
media: []
venue: CVPR 2024
authors:
  - name: Haoxi Ran
    self: true
  - name: Vitor Guizilini
    self: false
  - name: Yue Wang
    self: false
abstract: Controllable LiDAR Generation with Diffusion Models
---

## Authors
Xiaoyu Tian, **Haoxi Ran**, Yue Wang, Hang Zhao

## Abstraction
Diffusion models (DMs) excel in photo-realistic image synthesis, but their adaptation to LiDAR scene generation poses a substantial hurdle. This is primarily because DMs operating in the point space struggle to preserve the curve-like patterns and 3D geometry of LiDAR scenes, which consumes much of their representation power. 
In this paper, we propose **LiDAR Diffusion Models** (LiDMs) to generate LiDAR-realistic scenes from a latent space tailored to capture the realism of LiDAR scenes by incorporating geometric priors into the learning pipeline. 
Our method targets three major desiderata: pattern realism, geometry realism, and object realism. Specifically, we introduce curve-wise compression to simulate real-world LiDAR patterns, point-wise coordinate supervision to learn scene geometry, and patch-wise encoding for a full 3D object context. 
With these three core designs, our method achieves competitive performance on unconditional LiDAR generation in 64-beam scenario and state of the art on conditional LiDAR generation, while maintaining high efficiency compared to point-based DMs (up to 107x faster). Furthermore, by compressing LiDAR scenes into a latent space, we enable the controllability of DMs with various conditions such as semantic maps, camera views, and text prompts.
